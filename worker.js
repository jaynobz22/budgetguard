import { neon } from '@neondatabase/serverless';

function hex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return hex(arr);
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return hex(digest);
}

function ctCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Non-API routes: serve static assets
    if (!pathname.startsWith('/api/')) {
      if (pathname.startsWith('/assets/')) {
        const resp = await env.ASSETS.fetch(request);
        if (resp.status === 404 || resp.headers.get('content-type')?.includes('text/html')) {
          return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
        }
        return resp;
      }
      return env.ASSETS.fetch(request);
    }

    if (!env.DATABASE_URL) {
      return new Response(
        JSON.stringify({ error: 'DATABASE_URL environment variable is not set.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const sql = neon(env.DATABASE_URL);

    const getToken = () => {
      const auth = request.headers.get('authorization') || '';
      if (auth.toLowerCase().startsWith('bearer ')) {
        return auth.slice('bearer '.length).trim();
      }
      return null;
    };

    const getSessionUser = async () => {
      const token = getToken();
      if (!token) return null;
      try {
        const rows = await sql`
          SELECT u.id, u.full_name, u.email, u.plan, u.created_at
          FROM bg_sessions s
          JOIN bg_users u ON u.id = s.user_id
          WHERE s.token = ${token} AND s.expires_at > NOW()
          LIMIT 1
        `;
        if (!rows || rows.length === 0) return null;
        const r = rows[0];
        return { id: r.id, fullName: r.full_name, email: r.email, plan: r.plan, createdAt: r.created_at };
      } catch {
        return null;
      }
    };

    // ----------------------------------------------------
    // POST /api/auth/register
    // ----------------------------------------------------
    if (pathname === '/api/auth/register' && request.method === 'POST') {
      const body = await readJson(request);
      const { fullName, email, password, plan } = body;
      if (!fullName || !email || !password) {
        return new Response(JSON.stringify({ error: 'Please fill all required fields.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const cleanName = String(fullName).trim();

      try {
        const existing = await sql`SELECT id FROM bg_users WHERE email = ${cleanEmail} LIMIT 1`;
        if (existing.length > 0) {
          return new Response(JSON.stringify({ error: 'An account with this email already exists.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        const salt = randomHex(16);
        const digest = await hashPassword(password, salt);
        const passwordHash = `${salt}:${digest}`;
        const userPlan = plan === 'paid' ? 'paid' : 'free';

        const inserted = await sql`
          INSERT INTO bg_users (full_name, email, password_hash, plan)
          VALUES (${cleanName}, ${cleanEmail}, ${passwordHash}, ${userPlan})
          RETURNING id, full_name, email, plan, created_at
        `;
        const newUser = inserted[0];

        const token = randomHex(32);
        await sql`
          INSERT INTO bg_sessions (token, user_id)
          VALUES (${token}, ${newUser.id})
        `;

        return new Response(
          JSON.stringify({
            token,
            user: {
              id: newUser.id,
              fullName: newUser.full_name,
              email: newUser.email,
              plan: newUser.plan,
              createdAt: newUser.created_at
            }
          }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Registration failed.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // ----------------------------------------------------
    // POST /api/auth/login
    // ----------------------------------------------------
    if (pathname === '/api/auth/login' && request.method === 'POST') {
      const body = await readJson(request);
      const { email, password } = body;
      if (!email || !password) {
        return new Response(JSON.stringify({ error: 'Email and password required.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const cleanEmail = String(email).trim().toLowerCase();

      try {
        const rows = await sql`
          SELECT id, full_name, email, password_hash, plan, created_at
          FROM bg_users
          WHERE email = ${cleanEmail}
          LIMIT 1
        `;

        if (!rows || rows.length === 0) {
          return new Response(JSON.stringify({ error: 'Incorrect email or password.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        const userRow = rows[0];
        const [salt, expectedHash] = (userRow.password_hash || '').split(':');
        if (!salt || !expectedHash) {
          return new Response(JSON.stringify({ error: 'Invalid password format.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        const actualHash = await hashPassword(password, salt);
        if (!ctCompare(expectedHash, actualHash)) {
          return new Response(JSON.stringify({ error: 'Incorrect email or password.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        const token = randomHex(32);
        await sql`
          INSERT INTO bg_sessions (token, user_id)
          VALUES (${token}, ${userRow.id})
        `;

        return new Response(
          JSON.stringify({
            token,
            user: {
              id: userRow.id,
              fullName: userRow.full_name,
              email: userRow.email,
              plan: userRow.plan,
              createdAt: userRow.created_at
            }
          }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Login failed.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // ----------------------------------------------------
    // GET /api/auth/me
    // ----------------------------------------------------
    if (pathname === '/api/auth/me' && request.method === 'GET') {
      const user = await getSessionUser();
      if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({ user }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // ----------------------------------------------------
    // PATCH /api/auth/plan
    // ----------------------------------------------------
    if (pathname === '/api/auth/plan' && request.method === 'PATCH') {
      const user = await getSessionUser();
      if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const body = await readJson(request);
      const newPlan = body.plan === 'paid' ? 'paid' : 'free';

      try {
        await sql`UPDATE bg_users SET plan = ${newPlan}, updated_at = NOW() WHERE id = ${user.id}`;
        user.plan = newPlan;
        return new Response(JSON.stringify({ user }), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: 'Failed to update plan.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // ----------------------------------------------------
    // POST /api/auth/logout
    // ----------------------------------------------------
    if (pathname === '/api/auth/logout' && request.method === 'POST') {
      const token = getToken();
      if (token) {
        try {
          await sql`DELETE FROM bg_sessions WHERE token = ${token}`;
        } catch {}
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // ----------------------------------------------------
    // GET /api/prices
    // ----------------------------------------------------
    if (pathname === '/api/prices' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const store = params.get('store');
      const barcode = params.get('barcode');

      try {
        let rows;
        if (store && barcode) {
          rows = await sql`
            SELECT store_name, barcode, item_name, unit_price, updated_at
            FROM bg_branch_prices
            WHERE store_name = ${store} AND barcode = ${barcode}
            ORDER BY updated_at DESC LIMIT 1
          `;
        } else if (store) {
          rows = await sql`
            SELECT store_name, barcode, item_name, unit_price, updated_at
            FROM bg_branch_prices
            WHERE store_name = ${store}
            ORDER BY updated_at DESC
          `;
        } else if (barcode) {
          rows = await sql`
            SELECT store_name, barcode, item_name, unit_price, updated_at
            FROM bg_branch_prices
            WHERE barcode = ${barcode}
            ORDER BY updated_at DESC
          `;
        } else {
          rows = await sql`
            SELECT store_name, barcode, item_name, unit_price, updated_at
            FROM bg_branch_prices
            ORDER BY updated_at DESC LIMIT 100
          `;
        }

        const data = (rows || []).map((r) => ({
          storeName: r.store_name,
          barcode: r.barcode,
          itemName: r.item_name,
          unitPrice: Number(r.unit_price),
          updatedAt: r.updated_at
        }));

        return new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Failed to fetch prices' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // ----------------------------------------------------
    // POST /api/prices
    // ----------------------------------------------------
    if (pathname === '/api/prices' && request.method === 'POST') {
      const body = await readJson(request);
      const { storeName, barcode, itemName, unitPrice } = body;

      if (!storeName || !barcode || !itemName || typeof unitPrice !== 'number') {
        return new Response(JSON.stringify({ error: 'Missing price fields.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      try {
        await sql`
          INSERT INTO bg_branch_prices (store_name, barcode, item_name, unit_price, updated_at)
          VALUES (${storeName}, ${barcode}, ${itemName}, ${unitPrice}, NOW())
          ON CONFLICT (store_name, barcode)
          DO UPDATE SET
            item_name = EXCLUDED.item_name,
            unit_price = EXCLUDED.unit_price,
            updated_at = NOW()
        `;

        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Failed to save price.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
