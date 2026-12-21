import { neon } from '@neondatabase/serverless';
import { publicUser, paymentInput, canUse, PLANS } from './payments/rules.mjs';
import { purchaseInput, periodInput, summarize } from './purchases/rules.mjs';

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
        { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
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
          SELECT u.*
          FROM bg_sessions s
          JOIN bg_users u ON u.id = s.user_id
          WHERE s.token = ${token} AND s.expires_at > NOW()
          LIMIT 1
        `;
        if (!rows || rows.length === 0) return null;
        const r = rows[0];
        return publicUser(r);
      } catch {
        return null;
      }
    };

    if (pathname.startsWith('/api/subscription') || pathname.startsWith('/api/admin/payments')) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
      try {
        const isAdmin = pathname.startsWith('/api/admin/payments');
        let user;
        if (isAdmin) {
          if (!env.PAYMENT_ADMIN_KEY || env.PAYMENT_ADMIN_KEY.length < 32) return json({ error: 'Payment review is not configured.' }, 503);
          if (!ctCompare(getToken(), env.PAYMENT_ADMIN_KEY)) return json({ error: 'Unauthorized' }, 401);
        } else {
          user = await getSessionUser();
          if (!user) return json({ error: 'Please log in again.' }, 401);
          if (!env.PAYMENT_ADMIN_KEY || env.PAYMENT_ADMIN_KEY.length < 32) return json({ error: 'Payments are not open yet. Contact jdabblogger@gmail.com before sending money.' }, 503);
        }
        if (pathname === '/api/subscription' && request.method === 'GET') {
          const rows = await sql`SELECT * FROM bg_payments WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 30`;
          const payments = rows.map((p) => ({ id: p.id, plan: p.plan || 'pro', reference: p.reference, paid_on: p.paid_on, amount: p.amount, status: p.status, review_note: p.review_note, pro_until: p.pro_until, created_at: p.created_at }));
          return json({ user, payments, plans: PLANS });
        }
        if (pathname === '/api/subscription' && request.method === 'POST') {
          let input;
          try { input = paymentInput(await readJson(request)); } catch(e) { return json({ error: e.message }, 400); }
          const rows = await sql`INSERT INTO bg_payments (id, user_id, reference, paid_on, amount, plan) VALUES (${crypto.randomUUID()}, ${user.id}, ${input.reference}, ${input.paidOn}, ${input.amount}, ${input.plan}) ON CONFLICT DO NOTHING RETURNING id, reference, status, plan, amount`;
          if (!rows.length) return json({ error: 'A request is already pending or this reference was already submitted. Check your payment history or contact support.' }, 409);
          return json({ payment: rows[0] }, 201);
        }
        if (pathname === '/api/admin/payments' && request.method === 'GET') {
          const payments = await sql`SELECT p.*, u.email, u.full_name FROM bg_payments p JOIN bg_users u ON u.id = p.user_id ORDER BY (p.status = 'pending') DESC, p.created_at DESC LIMIT 100`;
          return json({ payments });
        }
        const match = pathname.match(/^\/api\/admin\/payments\/([a-f0-9-]{36})$/);
        if (match && request.method === 'PATCH') {
          const body = await readJson(request);
          if (!body || !['approved','rejected'].includes(body.status) || body.verified !== true) return json({ error: 'Confirm that you checked the actual bank transaction first.' }, 400);
          const note = typeof body.note === 'string' ? body.note.trim().slice(0,300) : '';
          if (body.status === 'rejected' && !note) return json({ error: 'Please explain why this request is rejected.' }, 400);
          // Lock the user then the payment; one atomic statement grants the paid period only once.
          // Pro adds one month after any current Pro or Premium access; Premium adds one year.
          const rows = body.status === 'approved' ? await sql`
            WITH locked_user AS MATERIALIZED (
              SELECT u.id, u.pro_until, u.premium_until FROM bg_users u JOIN bg_payments p ON p.user_id = u.id WHERE p.id = ${match[1]} FOR UPDATE OF u
            ), verified AS (
              UPDATE bg_payments p SET status = 'approved', review_note = ${note},
                pro_until = CASE WHEN p.plan = 'premium' THEN GREATEST(NOW(), lu.premium_until) + INTERVAL '1 year'
                  ELSE GREATEST(NOW(), lu.pro_until, lu.premium_until) + INTERVAL '1 month' END, updated_at = NOW()
              FROM locked_user lu WHERE p.id = ${match[1]} AND p.user_id = lu.id AND p.status = 'pending' RETURNING p.*
            ), granted AS (
              UPDATE bg_users u SET
                premium_until = CASE WHEN v.plan = 'premium' THEN v.pro_until ELSE u.premium_until END,
                pro_until = CASE WHEN v.plan = 'premium' THEN u.pro_until ELSE v.pro_until END,
                plan = 'paid', updated_at = NOW()
              FROM verified v WHERE u.id = v.user_id RETURNING u.id
            ) SELECT v.* FROM verified v JOIN granted g ON g.id = v.user_id
          ` : await sql`UPDATE bg_payments SET status = 'rejected', review_note = ${note}, updated_at = NOW() WHERE id = ${match[1]} AND status = 'pending' RETURNING *`;
          if (!rows.length) return json({ error: 'This request was already reviewed or does not exist. Refresh the list.' }, 409);
          return json({ payment: rows[0] });
        }
        return json({ error: 'Not found' }, 404);
      } catch(e) {
        // Do not expose database internals or private connection details.
        return json({ error: 'Payment service is unavailable. Contact support; do not send another payment.' }, 503);
      }
    }

    // Purchase History: every read, save and delete is limited to the signed-in shopper's own rows.
    if (pathname === '/api/purchases' || pathname.startsWith('/api/purchases/')) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
      try {
        const user = await getSessionUser();
        if (!user) return json({ error: 'Please log in again.' }, 401);
        // Pro and Premium only. Saved records are kept and become readable again after renewal.
        if (!canUse(user.plan, 'history')) return json({ error: 'Purchase History needs Pro or Premium. Subscribe or renew in Account > Plans.' }, 403);
        if (pathname === '/api/purchases' && request.method === 'GET') {
          let period;
          try { period = periodInput(url.searchParams.get('year'), url.searchParams.get('month')); } catch (e) { return json({ error: e.message }, 400); }
          const yearRows = await sql`
            SELECT EXTRACT(MONTH FROM purchased_on)::int AS month, SUM(amount_paid)::float8 AS total, COUNT(*)::int AS count
            FROM bg_purchases WHERE user_id = ${user.id} AND purchased_on >= ${period.year + '-01-01'}::date AND purchased_on < ${(period.year + 1) + '-01-01'}::date
            GROUP BY 1`;
          const rows = await sql`
            SELECT id, to_char(purchased_on, 'YYYY-MM-DD') AS purchased_on, store_name, estimated_total::float8 AS estimated_total,
              amount_paid::float8 AS amount_paid, item_count, items, created_at
            FROM bg_purchases WHERE user_id = ${user.id} AND purchased_on >= ${period.from}::date AND purchased_on < ${period.to}::date
            ORDER BY purchased_on DESC, created_at DESC LIMIT 501`;
          return json({ year: period.year, month: period.month, ...summarize(yearRows, period.month), purchases: rows.slice(0, 500), truncated: rows.length > 500 });
        }
        if (pathname === '/api/purchases' && request.method === 'POST') {
          let input;
          try { input = purchaseInput(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          const rows = await sql`
            INSERT INTO bg_purchases (id, user_id, purchased_on, store_name, estimated_total, amount_paid, item_count, items)
            VALUES (${input.id}, ${user.id}, ${input.purchasedOn}::date, ${input.storeName}, ${input.estimatedTotal}, ${input.amountPaid}, ${input.items.length}, ${JSON.stringify(input.items)}::jsonb)
            ON CONFLICT (id) DO NOTHING RETURNING id`;
          if (rows.length) return json({ saved: true, id: input.id, amountPaid: input.amountPaid }, 201);
          // A retry of the same save must not record the purchase twice.
          const mine = await sql`SELECT id FROM bg_purchases WHERE id = ${input.id} AND user_id = ${user.id}`;
          return mine.length ? json({ saved: true, id: input.id, amountPaid: input.amountPaid }) : json({ error: 'This purchase could not be saved. Please try again.' }, 409);
        }
        const one = pathname.match(/^\/api\/purchases\/([a-f0-9-]{36})$/);
        if (one && request.method === 'DELETE') {
          const rows = await sql`DELETE FROM bg_purchases WHERE id = ${one[1]} AND user_id = ${user.id} RETURNING id`;
          return rows.length ? json({ deleted: true }) : json({ error: 'This record was not found. Refresh your history.' }, 404);
        }
        return json({ error: 'Not found' }, 404);
      } catch (e) {
        return json({ error: 'Purchase History is unavailable right now. Your cart was not changed; please try again.' }, 503);
      }
    }

    // ----------------------------------------------------
    // POST /api/auth/register
    // ----------------------------------------------------
    if (pathname === '/api/auth/register' && request.method === 'POST') {
      const body = await readJson(request);
      const { fullName, email, password, plan } = body;
      if (!fullName || !email || !password) {
        return new Response(JSON.stringify({ error: 'Please fill all required fields.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const cleanName = String(fullName).trim();

      try {
        const existing = await sql`SELECT id FROM bg_users WHERE email = ${cleanEmail} LIMIT 1`;
        if (existing.length > 0) {
          return new Response(JSON.stringify({ error: 'An account with this email already exists.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
          });
        }

        const salt = randomHex(16);
        const digest = await hashPassword(password, salt);
        const passwordHash = `${salt}:${digest}`;
        const userPlan = 'free'; // Only a verified payment may grant Pro.

        const inserted = await sql`
          INSERT INTO bg_users (full_name, email, password_hash, plan)
          VALUES (${cleanName}, ${cleanEmail}, ${passwordHash}, ${userPlan})
          RETURNING *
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
            user: publicUser(newUser)
          }),
          { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Registration failed.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }

      const cleanEmail = String(email).trim().toLowerCase();

      try {
        const rows = await sql`
          SELECT *
          FROM bg_users
          WHERE email = ${cleanEmail}
          LIMIT 1
        `;

        if (!rows || rows.length === 0) {
          return new Response(JSON.stringify({ error: 'Incorrect email or password.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
          });
        }

        const userRow = rows[0];
        const [salt, expectedHash] = (userRow.password_hash || '').split(':');
        if (!salt || !expectedHash) {
          return new Response(JSON.stringify({ error: 'Invalid password format.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
          });
        }

        const actualHash = await hashPassword(password, salt);
        if (!ctCompare(expectedHash, actualHash)) {
          return new Response(JSON.stringify({ error: 'Incorrect email or password.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
            user: publicUser(userRow)
          }),
          { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Login failed.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }
      return new Response(JSON.stringify({ user }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    // ----------------------------------------------------
    // PATCH /api/auth/plan
    // ----------------------------------------------------
    if (pathname === '/api/auth/plan') {
      return Response.json({ error: 'Paid plans require a verified payment. Open Account to subscribe.' }, { status: 403 });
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
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Failed to fetch prices' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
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
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message || 'Failed to save price.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
