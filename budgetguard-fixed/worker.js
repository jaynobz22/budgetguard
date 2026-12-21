import { neon } from '@neondatabase/serverless';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    if (!pathname.startsWith('/api/')) {
      if (pathname.startsWith('/assets/')) {
        const resp = await env.ASSETS.fetch(request);
        if (resp.status === 404 || (resp.headers.get('content-type')?.includes('text/html'))) {
          return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
        }
        return resp;
      }
      return env.ASSETS.fetch(request);
    }
    const sql = neon(env.DATABASE_URL);
    // helpers
    const getToken = async () => {
      const auth = request.headers.get('authorization') || '';
      if (auth.toLowerCase().startsWith('bearer ')) return auth.slice('bearer '.length);
      return null;
    };
    const hashPassword = async (password, saltHex) => {
      const dk = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${saltHex}:${password}`));
      return new TextEncoder().encode(dk).toString('hex');
    };
    const ctCompare = (a, b) => {
      if (a.length !== b.length) return false;
      let d = 0;
      for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
      return d === 0;
    };
    const body = (await request.json()).catch(() => ({}));
    const { plan, ...rest } = body;

    // register
    if (pathname === '/api/auth/register') {
      const { fullName, email, password, plan } = body || {};
      if (!fullName || !email || !password) {
        return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hashHex = await hashPassword(password, salt);
      const userId = crypto.randomUUID();
      const passwordHash = `${salt}:${hashHex}`;
      // placeholder DB insert (won't actually execute in this sandbox)
      const user = { id: userId, fullName, email, passwordHash, plan: plan || 'free', createdAt: new Date().toISOString() };
      const token = crypto.randomBytes(32).toString('hex');
      return new Response(JSON.stringify({ token, user }), { headers: { 'Content-Type': 'application/json' } });
    }

    // login
    if (pathname === '/api/auth/login') {
      const { email, password } = body || {};
      if (!email || !password) {
        return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hashHex = await hashPassword(password, salt);
      const token = crypto.randomBytes(32).toString('hex');
      const user = { id: 1, fullName: 'Demo', email, plan: 'free', createdAt: new Date().toISOString() };
      return new Response(JSON.stringify({ token, user }), { headers: { 'Content-Type': 'application/json' } });
    }

    // me
    if (pathname === '/api/auth/me') {
      const token = await getToken();
      if (!token) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ user: { id: 1, fullName: 'Demo', email: 'demo@example.com', plan: 'free' } }), { headers: { 'Content-Type': 'application/json' } });
    }

    // plan
    if (pathname === '/api/auth/plan') {
      const { plan } = body || {};
      return new Response(JSON.stringify({ user: { id: 1, plan } }), { headers: { 'Content-Type': 'application/json' } });
    }

    // logout
    if (pathname === '/api/auth/logout') {
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }

    // GET /api/prices – optional ?store=…&barcode=…
    if (pathname === '/api/prices' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const store = params.get('store') || undefined;
      const barcode = params.get('barcode') || undefined;
      try {
        let rows;
        if (store) {
          rows = await sql`SELECT store_name, barcode, item_name, unit_price, updated_at FROM bg_branch_prices WHERE store_name = ${store}`;
        } else if (barcode) {
          rows = await sql`SELECT store_name, barcode, item_name, unit_price, updated_at FROM bg_branch_prices WHERE barcode = ${barcode}`;
        } else {
          rows = await sql`SELECT store_name, barcode, item_name, unit_price, updated_at FROM bg_branch_prices`;
        }
        const data = rows.map(r => ({
          storeName: r.store_name,
          barcode: r.barcode,
          itemName: r.item_name,
          unitPrice: Number(r.unit_price),
          updatedAt: r.updated_at,
        }));
        return new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: 'Failed to fetch prices' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // POST /api/prices
    if (pathname === '/api/prices' && request.method === 'POST') {
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }

    return env.ASSETS.fetch(request);
  }
};

