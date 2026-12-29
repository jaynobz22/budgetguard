import { referralCode, payoutInput } from './affiliates/rules.mjs';
import { neon } from '@neondatabase/serverless';
import { publicUser, paymentInput, canUse, CREDIT_PACKS, CREDIT_COSTS, FREE_TASTE_CREDITS } from './payments/rules.mjs';
import { CRYPTO_ELIGIBLE_PACKS, CRYPTO_NETWORKS, CRYPTO_QUOTE_TTL_MINUTES, cryptoQuoteAmount, normalizeCryptoHash, inspectSolanaUsdtTransaction, inspectTronUsdtEvents, receivedAmountCoversPack } from './payments/crypto.mjs';
import { checkoutCountry, internationalPaypalUsdPrice, paymentCountry } from './payments/international.mjs';
import { purchaseInput, periodInput, summarize } from './purchases/rules.mjs';
import { stockInput, itemPatch, saleInput, utangPaymentInput, manilaDate } from './store/rules.mjs';
import { handleAi, handleCart, handleAuthVoiceParse, verifyAuthVoiceTicket } from './ai/server.mjs';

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

function paypalBasicAuth(clientId, clientSecret) {
  return `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
}

async function latestUsdRates() {
  const response = await fetch('https://open.er-api.com/v6/latest/USD', {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
  });
  const data = await response.json().catch(() => ({}));
  const updatedAt = Number(data?.time_last_update_unix);
  const updatedAtMs = updatedAt * 1000;
  const now = Date.now();
  if (!response.ok || data?.result !== 'success' || data?.base_code !== 'USD' ||
      !data?.rates || !Number.isFinite(updatedAt) ||
      now - updatedAtMs > 36 * 60 * 60 * 1000 || updatedAtMs > now + 60 * 1000) {
    throw new Error('The latest USD exchange rate is unavailable right now.')
  }
  return { rates: data.rates, updatedAt: new Date(updatedAtMs).toISOString() }
}

function checkoutCountryFrom(request, body) {
  const country = typeof body?.country === 'string' ? body.country : 'PH'
  if (!paymentCountry(country)) return { error: 'Choose a supported country.' }
  if (!checkoutCountry(country) || request.headers.get('cf-ipcountry') === 'RU') {
    return { error: 'Checkout is not available for this country.' }
  }
  return { country }
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

const worker = {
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

    if (pathname === '/api/auth/voice-parse') {
      return await handleAuthVoiceParse(request, env, sql);
    }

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
          SELECT u.*,
            (SELECT COUNT(*)::int FROM bg_ai_actions a WHERE a.user_id=u.id AND a.status='completed') AS trial_ai_uses,
            (SELECT COUNT(*)::int FROM bg_ai_actions a WHERE a.user_id=u.id AND a.status='completed' AND a.usage_date=(NOW() AT TIME ZONE 'Asia/Manila')::date) AS daily_ai_uses,
            EXISTS(
              SELECT 1 FROM bg_ai_actions a
              WHERE a.user_id=u.id AND a.status='completed' AND a.destination='cart'
                AND a.completed_at > COALESCE(u.last_purchase_saved_at, '-infinity'::timestamptz)
            ) AS ai_used_in_session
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

    if (pathname === '/api/cart' || pathname === '/api/ai/scan' || pathname === '/api/ai/voice') {
      try {
        const user = await getSessionUser();
        if (!user) return Response.json({ error: 'Please log in again.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
        if (pathname === '/api/cart') return await handleCart(request, sql, user);
        const internal = async (path, body, token) => {
          const response = await worker.fetch(new Request(new URL(path, request.url), {
            method: 'POST', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body),
          }), env, ctx);
          return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
        };
        return await handleAi(request, env, ctx, sql, user, getToken(), internal);
      } catch {
        return Response.json({ error: 'SMART AI could not complete the request. Please refresh before trying again.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
      }
    }

    if (pathname === '/api/affiliate' || pathname.startsWith('/api/affiliate/') || pathname.startsWith('/api/admin/affiliates') || pathname.startsWith('/api/admin/affiliate-payouts')) {
      const json = (data, status = 200) => Response.json(data, {status,headers:{'Cache-Control':'no-store'}});
      try {
        const user = await getSessionUser();
        if (!user) return json({error:'Please log in again.'},401);
        const admin = pathname.startsWith('/api/admin/');
        if (admin && user.isPaymentAdmin !== true) return json({error:'Only the payment administrator can access this page.'},403);
        const page = Math.min(100000,Math.max(1,parseInt(url.searchParams.get('page') || '1',10) || 1));
        const offset = (page-1)*50;
        if (pathname === '/api/affiliate' && request.method === 'GET') {
          const [summary] = await sql`SELECT u.referral_code,
            (SELECT COUNT(*)::int FROM bg_users WHERE sponsor_id=u.id) AS direct_count,
            (SELECT COUNT(*)::int FROM bg_users b JOIN bg_users d ON b.sponsor_id=d.id WHERE d.sponsor_id=u.id) AS second_count,
            COALESCE((SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=u.id),0)::float8 AS earned,
            COALESCE((SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=u.id AND status='pending'),0)::float8 AS reserved,
            COALESCE((SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=u.id AND status='paid'),0)::float8 AS paid
            FROM bg_users u WHERE u.id=${user.id}`;
          const commissions = await sql`SELECT id,level,plan,amount::float8,created_at FROM bg_affiliate_commissions WHERE beneficiary_id=${user.id} ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ${offset}`;
          const payouts = await sql`SELECT id,amount::float8,recipient_name,status,reference,review_note,created_at,reviewed_at FROM bg_affiliate_payouts WHERE user_id=${user.id} ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ${offset}`;
          const [pending] = await sql`SELECT id,amount::float8 FROM bg_affiliate_payouts WHERE user_id=${user.id} AND status='pending'`;
          const isPaidSponsor = user.hasPaidTopup || ['pro', 'premium', 'smart_ai'].includes(user.basePlan);
          return json({summary:{...summary,available:Math.max(0,Math.round((summary.earned-summary.reserved-summary.paid)*100)/100)},eligible:isPaidSponsor,eligiblePremium:user.hasPaidTopup || ['premium', 'smart_ai'].includes(user.basePlan),commissions:commissions.slice(0,50),payouts:payouts.slice(0,50),pending,page,hasMore:commissions.length>50 || payouts.length>50});
        }
        if (pathname === '/api/affiliate/payouts' && request.method === 'POST') {
          let input; try { input=payoutInput(await readJson(request)); } catch(e) { return json({error:e.message},400); }
          const rows=await sql`WITH locked AS MATERIALIZED (SELECT id FROM bg_users WHERE id=${user.id} FOR UPDATE), balance AS (
            SELECT l.id,COALESCE((SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=l.id),0)-COALESCE((SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=l.id AND status IN ('pending','paid')),0) AS available FROM locked l
          ) INSERT INTO bg_affiliate_payouts(id,user_id,amount,recipient_name,qr)
          SELECT ${crypto.randomUUID()},id,${input.amount},${input.recipientName},${input.qr} FROM balance WHERE available>=${input.amount}
            AND NOT EXISTS(SELECT 1 FROM bg_affiliate_payouts WHERE user_id=${user.id} AND status='pending')
          ON CONFLICT DO NOTHING RETURNING id`;
          return rows.length ? json({requested:true},201) : json({error:'Insufficient available earnings or a payout is already pending. Refresh your dashboard.'},409);
        }
        if (pathname === '/api/admin/affiliates' && request.method === 'GET') {
          const rows=await sql`SELECT u.id,u.full_name,u.email,u.referral_code,
            (SELECT COUNT(*)::int FROM bg_users WHERE sponsor_id=u.id) AS direct_count,
            (SELECT COUNT(*)::int FROM bg_users b JOIN bg_users d ON b.sponsor_id=d.id WHERE d.sponsor_id=u.id) AS second_count,
            COALESCE((SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=u.id),0)::float8 AS earned,
            COALESCE(u.has_paid_topup OR u.pro_until>NOW() OR u.premium_until>NOW() OR u.smart_ai_until>NOW() OR EXISTS(SELECT 1 FROM bg_payments bp WHERE bp.user_id=u.id AND bp.status='approved'),FALSE) AS eligible,
            COALESCE(u.has_paid_topup OR u.premium_until>NOW() OR u.smart_ai_until>NOW(),FALSE) AS "eligiblePremium"
            FROM bg_users u WHERE EXISTS(SELECT 1 FROM bg_users WHERE sponsor_id=u.id) ORDER BY u.full_name,u.id LIMIT 51 OFFSET ${offset}`;
          return json({affiliates:rows.slice(0,50),hasMore:rows.length>50,page});
        }
        if (pathname === '/api/admin/affiliate-payouts' && request.method === 'GET') {
          const rows=await sql`SELECT p.id,p.amount::float8,p.recipient_name,p.status,p.reference,p.review_note,p.created_at,p.reviewed_at,u.full_name,u.email FROM bg_affiliate_payouts p JOIN bg_users u ON u.id=p.user_id ORDER BY (p.status='pending') DESC,p.created_at DESC,p.id DESC LIMIT 51 OFFSET ${offset}`;
          return json({payouts:rows.slice(0,50),hasMore:rows.length>50,page});
        }
        const match=pathname.match(/^\/api\/admin\/affiliate-payouts\/([a-f0-9-]{36})$/);
        if (match && request.method === 'GET') {
          const [payout]=await sql`SELECT p.*,u.full_name,u.email FROM bg_affiliate_payouts p JOIN bg_users u ON u.id=p.user_id WHERE p.id=${match[1]}`;
          return payout ? json({payout}) : json({error:'Payout not found.'},404);
        }
        if (match && request.method === 'PATCH') {
          const body=await readJson(request);
          const reference=typeof body.reference==='string' ? body.reference.trim().slice(0,100) : '';
          const note=typeof body.note==='string' ? body.note.trim().slice(0,300) : '';
          if (!['paid','rejected'].includes(body.status) || (body.status==='paid' && (body.verified!==true || reference.length<6)) || (body.status==='rejected' && !note)) return json({error:'For payment, confirm you sent it and enter its reference (at least 6 characters). For rejection, enter a reason.'},400);
          const rows=await sql`WITH locked AS MATERIALIZED (SELECT u.id FROM bg_users u JOIN bg_affiliate_payouts p ON p.user_id=u.id WHERE p.id=${match[1]} FOR UPDATE OF u) UPDATE bg_affiliate_payouts p SET status=${body.status},reference=${body.status==='paid'?reference:''},review_note=${note},reviewed_at=NOW() FROM locked l WHERE p.user_id=l.id AND p.id=${match[1]} AND p.status='pending' RETURNING p.id`;
          return rows.length ? json({reviewed:true}) : json({error:'This payout was already reviewed. Refresh the list.'},409);
        }
        return json({error:'Not found'},404);
      } catch(e) { return json({error:'Affiliate service is unavailable. Refresh or contact support; do not resubmit a payment.'},503); }
    }

    if (pathname.startsWith('/api/subscription') || pathname.startsWith('/api/admin/payments') || pathname.startsWith('/api/paypal/') || pathname.startsWith('/api/crypto/')) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
      try {
        const isAdmin = pathname.startsWith('/api/admin/payments');
        let user;
        if (isAdmin) {
          user = await getSessionUser();
          const ownerKey = env.PAYMENT_ADMIN_KEY?.length >= 32 && ctCompare(getToken(), env.PAYMENT_ADMIN_KEY);
          if (!ownerKey && !user) return json({ error: 'Please log in again.' }, 401);
          if (!ownerKey && user?.isPaymentAdmin !== true) return json({ error: 'Only the payment administrator can review payments.' }, 403);
        } else {
          user = await getSessionUser();
          if (!user) return json({ error: 'Please log in again.' }, 401);
          if (!env.PAYMENT_ADMIN_KEY || env.PAYMENT_ADMIN_KEY.length < 32) return json({ error: 'Payments are not open yet. Contact jdabblogger@gmail.com before sending money.' }, 503);
        }
        if (pathname === '/api/subscription' && request.method === 'GET') {
          const rows = await sql`SELECT * FROM bg_payments WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 30`;
          const payments = rows.map((p) => ({ id: p.id, plan: p.plan || 'starter', billing_period: p.billing_period || 'topup', credits_granted: Number(p.credits_granted) || 0, reference: p.reference, paid_on: p.paid_on, amount: p.amount, charged_amount: p.charged_amount ?? p.amount, currency: p.currency || 'PHP', status: p.status, review_note: p.review_note, pro_until: p.pro_until, created_at: p.created_at }));
          return json({ user, payments, packs: CREDIT_PACKS, plans: CREDIT_PACKS });
        }
    if (pathname === '/api/paypal/pricing' && request.method === 'GET') {
      const country = url.searchParams.get('country') || 'PH';
      const selectedCountry = paymentCountry(country);
      if (!selectedCountry) return json({ error: 'Choose a supported country.' }, 400);
      if (!checkoutCountry(country) || request.headers.get('cf-ipcountry') === 'RU') {
        return json({ error: 'Checkout is not available for this country.' }, 403);
      }
      if (country === 'PH') {
        const prices = Object.fromEntries(Object.values(CREDIT_PACKS).map(pack => [pack.id, {
          amount: pack.paypalPrice,
          currency: 'PHP',
          localEstimate: pack.paypalPrice,
        }]));
        return json({ country, currency: 'PHP', chargeCurrency: 'PHP', prices });
      }
      try {
        const { rates, updatedAt } = await latestUsdRates();
        const phpPerUsd = Number(rates.PHP);
        const localPerUsd = Number(rates[selectedCountry.currency]);
        if (!Number.isFinite(phpPerUsd) || phpPerUsd <= 0 ||
            !Number.isFinite(localPerUsd) || localPerUsd <= 0) {
          return json({ error: `A current ${selectedCountry.currency} estimate is unavailable.` }, 502);
        }
        const prices = Object.fromEntries(Object.values(CREDIT_PACKS).map(pack => {
          const amount = internationalPaypalUsdPrice(pack.price, phpPerUsd);
          return [pack.id, { amount, currency: 'USD', localEstimate: amount * localPerUsd }];
        }));
        return json({ country, currency: selectedCountry.currency, chargeCurrency: 'USD', rateUpdatedAt: updatedAt, prices });
      } catch (error) {
        console.error('International PayPal pricing unavailable', { error: error.message });
        return json({ error: 'International PayPal pricing is unavailable right now. Please try again shortly.' }, 502);
      }
    }

    if (pathname === '/api/paypal/config' && request.method === 'GET') {
      const clientId = env.PAYPAL_CLIENT_ID || '';
      const paypalEnv = env.PAYPAL_ENV || 'sandbox';
      return json({ clientId, env: paypalEnv });
    }

    if (pathname === '/api/paypal/create-order' && request.method === 'POST') {
      const user = await getSessionUser();
      if (!user) return json({ error: 'Please log in again.' }, 401);
      const clientId = env.PAYPAL_CLIENT_ID;
      const clientSecret = env.PAYPAL_CLIENT_SECRET;
      const paypalEnv = env.PAYPAL_ENV || 'sandbox';
      if (!clientId || !clientSecret) return json({ error: 'PayPal is not configured on the server.' }, 503);

      const body = await readJson(request);
      const selected = checkoutCountryFrom(request, body);
      if (selected.error) return json({ error: selected.error }, selected.error === 'Choose a supported country.' ? 400 : 403);
      const packId = body?.pack || body?.plan || 'starter';
      if (!Object.hasOwn(CREDIT_PACKS, packId)) return json({ error: 'Invalid credit pack selected.' }, 400);
      const pack = CREDIT_PACKS[packId];
      let currency = 'PHP';
      let amount = pack.paypalPrice;
      if (selected.country !== 'PH') {
        try {
          const { rates } = await latestUsdRates();
          amount = internationalPaypalUsdPrice(pack.price, Number(rates.PHP));
          currency = 'USD';
        } catch (error) {
          console.error('International PayPal order pricing unavailable', { error: error.message });
          return json({ error: 'International PayPal pricing is unavailable right now. Please try again shortly.' }, 502);
        }
      }

      const apiBase = paypalEnv === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
      const authHeader = paypalBasicAuth(clientId, clientSecret);

      const tokenRes = await fetch(`${apiBase}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      });
      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) {
        const rejectedCredentials = tokenRes.status === 401 || tokenData.error === 'invalid_client';
        const error = rejectedCredentials
          ? `PayPal rejected the ${paypalEnv} API credentials. Confirm the Client ID and secret belong to the same PayPal app.`
          : `Could not connect to PayPal (${paypalEnv} API, HTTP ${tokenRes.status}). Please try manual QR payment.`;
        console.error('PayPal OAuth request failed', {
          environment: paypalEnv,
          status: tokenRes.status,
          error: tokenData.error || 'missing_access_token',
        });
        return json({ error }, 502);
      }

      const orderRes = await fetch(`${apiBase}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              amount: {
                currency_code: currency,
                value: amount.toFixed(2),
              },
              custom_id: selected.country === 'PH'
                ? `${user.id}:${pack.id}`
                : `${user.id}:${pack.id}:${selected.country}:${amount.toFixed(2)}`,
              description: `${pack.label} (${pack.credits} Credits)`,
            },
          ],
        }),
      });
      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.id) {
        return json({ error: orderData.message || 'Could not create PayPal order.' }, 400);
      }
      return json({ id: orderData.id, status: orderData.status, amount, currency });
    }

    if (pathname === '/api/paypal/capture-order' && request.method === 'POST') {
      const user = await getSessionUser();
      if (!user) return json({ error: 'Please log in again.' }, 401);
      const clientId = env.PAYPAL_CLIENT_ID;
      const clientSecret = env.PAYPAL_CLIENT_SECRET;
      const paypalEnv = env.PAYPAL_ENV || 'sandbox';
      if (!clientId || !clientSecret) return json({ error: 'PayPal is not configured on the server.' }, 503);

      const body = await readJson(request);
      const selected = checkoutCountryFrom(request, body);
      if (selected.error) return json({ error: selected.error }, selected.error === 'Choose a supported country.' ? 400 : 403);
      const orderId = body?.orderId;
      const packId = body?.pack || body?.plan || 'starter';
      if (!orderId) return json({ error: 'PayPal order ID is required.' }, 400);
      if (!Object.hasOwn(CREDIT_PACKS, packId)) return json({ error: 'Invalid credit pack selected.' }, 400);
      const pack = CREDIT_PACKS[packId];

      const apiBase = paypalEnv === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
      const authHeader = paypalBasicAuth(clientId, clientSecret);

      const tokenRes = await fetch(`${apiBase}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      });
      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) {
        const rejectedCredentials = tokenRes.status === 401 || tokenData.error === 'invalid_client';
        const error = rejectedCredentials
          ? `PayPal rejected the ${paypalEnv} API credentials. Confirm the Client ID and secret belong to the same PayPal app.`
          : `Could not connect to PayPal (${paypalEnv} API, HTTP ${tokenRes.status}).`;
        console.error('PayPal OAuth request failed', {
          environment: paypalEnv,
          status: tokenRes.status,
          error: tokenData.error || 'missing_access_token',
        });
        return json({ error }, 502);
      }

      const orderRes = await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
      });
      const orderData = await orderRes.json().catch(() => ({}));
      const purchaseUnit = orderData.purchase_units?.[0];
      const orderCurrency = selected.country === 'PH' ? 'PHP' : 'USD';
      const customIdMatches = selected.country === 'PH'
        ? purchaseUnit?.custom_id === `${user.id}:${pack.id}`
        : new RegExp(`^${user.id}:${pack.id}:${selected.country}:\\d+\\.\\d{2}$`).test(purchaseUnit?.custom_id || '') &&
          Number(purchaseUnit.custom_id.split(':')[3]) === Number(purchaseUnit.amount?.value);
      if (!orderRes.ok || !customIdMatches || purchaseUnit.amount?.currency_code !== orderCurrency ||
          !Number.isFinite(Number(purchaseUnit.amount?.value)) || Number(purchaseUnit.amount.value) <= 0) {
        return json({ error: 'PayPal order does not match the selected pack. Please start checkout again.' }, 400);
      }
      const chargedAmount = Number(purchaseUnit.amount.value);

      const captureRes = await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
      });
      const captureData = await captureRes.json().catch(() => ({}));
      const capturedAmount = captureData.purchase_units?.[0]?.payments?.captures?.[0]?.amount;
      if (!captureRes.ok || captureData.status !== 'COMPLETED') {
        return json({ error: captureData.message || 'PayPal payment was not completed.' }, 400);
      }
      if (capturedAmount?.currency_code !== orderCurrency || Number(capturedAmount?.value) !== chargedAmount) {
        return json({ error: `PayPal captured an unexpected amount. Contact support with Order ID: ${orderId}` }, 500);
      }

      // Automatically insert/update payment record as completed and grant credits immediately in Neon
      const paidOn = new Date(Date.now() + 8*3600000).toISOString().slice(0, 10);
      const rows = await sql`
        WITH locked_user AS MATERIALIZED (
          SELECT u.id, u.pro_until, u.premium_until, u.smart_ai_until FROM bg_users u WHERE u.id = ${user.id} FOR UPDATE OF u
        ), inserted_payment AS (
          INSERT INTO bg_payments (id, user_id, reference, paid_on, amount, charged_amount, currency, plan, billing_period, credits_granted, status, review_note)
          VALUES (${crypto.randomUUID()}, ${user.id}, ${orderId}, ${paidOn}, ${pack.price}, ${chargedAmount}, ${orderCurrency}, ${pack.id}, ${pack.billingPeriod}, ${pack.credits}, 'completed', 'Instant PayPal payment captured automatically')
          ON CONFLICT (reference) DO UPDATE SET status = 'completed'
          RETURNING *
        ), granted AS (
          UPDATE bg_users u SET
            credits = u.credits + ${pack.credits},
            has_paid_topup = TRUE,
            plan = 'paid'
          FROM locked_user lu WHERE u.id = lu.id RETURNING u.id, u.credits
        )
        SELECT p.*, g.credits AS new_credits FROM inserted_payment p JOIN granted g ON g.id = p.user_id
      `;

      if (!rows || rows.length === 0) {
        return json({ error: 'Payment was captured by PayPal, but credit crediting failed. Contact support with Order ID: ' + orderId }, 500);
      }

      return json({ success: true, payment: rows[0], credits: rows[0].new_credits });
    }

    if (pathname === '/api/crypto/quote' && request.method === 'POST') {
      const body = await readJson(request);
      const selected = checkoutCountryFrom(request, body);
      if (selected.error) return json({ error: selected.error }, selected.error === 'Choose a supported country.' ? 400 : 403);
      const packId = body?.pack;
      const network = body?.network;
      if (!CRYPTO_ELIGIBLE_PACKS.includes(packId)) return json({ error: 'Choose a supported credit pack.' }, 400);
      if (!Object.hasOwn(CRYPTO_NETWORKS, network)) return json({ error: 'Choose USDT TRC20 or USDT Solana.' }, 400);

      let fx;
      try { fx = await latestUsdRates() } catch (error) {
        console.error('Latest USD/PHP rate unavailable', { error: error.message });
        return json({ error: 'The latest USD/PHP rate is unavailable right now. Please try again shortly.' }, 502);
      }
      const phpPerUsdt = Number(fx.rates.PHP);
      const rateUpdatedAtMs = Date.parse(fx.updatedAt);
      const now = Date.now();
      if (!Number.isFinite(phpPerUsdt) || phpPerUsdt <= 0 || !Number.isFinite(rateUpdatedAtMs)) {
        console.error('Latest USD/PHP rate unavailable', { invalidRate: true });
        return json({ error: 'The latest USD/PHP rate is unavailable right now. Please try again shortly.' }, 502);
      }

      const pack = CREDIT_PACKS[packId];
      const amountUsdt = cryptoQuoteAmount(pack.price, phpPerUsdt);
      const quoteId = crypto.randomUUID();
      const createdAt = new Date(now);
      const expiresAt = new Date(now + CRYPTO_QUOTE_TTL_MINUTES * 60 * 1000);
      const [quote] = await sql`
        INSERT INTO bg_crypto_quotes
          (id, user_id, pack, network, amount_usdt, php_per_usdt, rate_updated_at, expires_at)
        VALUES
          (${quoteId}, ${user.id}, ${packId}, ${network}, ${amountUsdt}, ${phpPerUsdt},
           ${fx.updatedAt}::timestamptz, ${expiresAt.toISOString()}::timestamptz)
        RETURNING id
      `;
      if (!quote) return json({ error: 'Could not create a crypto quote. Please try again.' }, 503);
      return json({
        quoteId,
        pack: packId,
        network,
        address: CRYPTO_NETWORKS[network].address,
        qr: CRYPTO_NETWORKS[network].qr,
        amountUsdt,
        phpPerUsdt,
        packPricePhp: pack.price,
        minimumReceivedPhp: pack.price,
        rateUpdatedAt: fx.updatedAt,
        createdAt: createdAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
      });
    }

    if (pathname === '/api/crypto/verify' && request.method === 'POST') {
      const body = await readJson(request);
      const selected = checkoutCountryFrom(request, body);
      if (selected.error) return json({ error: selected.error }, selected.error === 'Choose a supported country.' ? 400 : 403);
      const quoteId = typeof body?.quoteId === 'string' ? body.quoteId.trim() : '';
      if (!/^[a-f0-9-]{36}$/i.test(quoteId)) return json({ error: 'A valid crypto quote is required.' }, 400);
      const [quote] = await sql`
        SELECT id, user_id, pack, network, amount_usdt, php_per_usdt, created_at, expires_at, status
        FROM bg_crypto_quotes WHERE id = ${quoteId} AND user_id = ${user.id} AND status = 'pending'
      `;
      if (!quote) return json({ error: 'This crypto quote is not available. Request a fresh quote.' }, 404);
      const txHash = normalizeCryptoHash(quote.network, body?.txHash);
      if (!txHash) return json({ error: `Enter a valid ${quote.network === 'trc20' ? 'TRON transaction ID' : 'Solana transaction signature'}.` }, 400);

      let verifiedTransfer;
      if (quote.network === 'trc20') {
        const txRes = await fetch(`https://api.trongrid.io/v1/transactions/${encodeURIComponent(txHash)}/events?only_confirmed=true`, {
          headers: { Accept: 'application/json' },
        });
        const txData = await txRes.json().catch(() => ({}));
        if (!txRes.ok) {
          console.error('TRON transaction verification failed', { status: txRes.status });
          return json({ error: 'TRON verification is temporarily unavailable. Please try again later.' }, 502);
        }
        verifiedTransfer = inspectTronUsdtEvents(txData, txHash, CRYPTO_NETWORKS.trc20.address);
      } else {
        const txRes = await fetch('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTransaction',
            params: [txHash, { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 }],
          }),
        });
        const txData = await txRes.json().catch(() => ({}));
        if (!txRes.ok || txData?.error) {
          console.error('Solana transaction verification failed', { status: txRes.status, code: txData?.error?.code || 'rpc_error' });
          return json({ error: 'Solana verification is temporarily unavailable. Please try again later.' }, 502);
        }
        verifiedTransfer = inspectSolanaUsdtTransaction(txData, txHash, CRYPTO_NETWORKS.solana.address);
      }

      if (!verifiedTransfer) return json({ error: 'Transaction not found, not finalized, or it did not send USDT to the selected RedotPay address.' }, 409);

      const createdAtMs = Date.parse(quote.created_at);
      const expiresAtMs = Date.parse(quote.expires_at);
      if (verifiedTransfer.timestampMs < createdAtMs - 60 * 1000 || verifiedTransfer.timestampMs > expiresAtMs) {
        return json({ error: 'The transfer was outside this quote’s 15-minute validity window. Contact support with the transaction hash.' }, 400);
      }

      const pack = CREDIT_PACKS[quote.pack];
      const phpPerUsdt = Number(quote.php_per_usdt);
      if (!receivedAmountCoversPack(verifiedTransfer.receivedMicroUsdt, phpPerUsdt, pack.price)) {
        return json({ error: `The verified transfer is short. At least ${pack.price.toFixed(2)} PHP equivalent must reach the wallet; network gas is paid separately.` }, 400);
      }

      const reference = `crypto-${quote.network}:${txHash}`;
      const paidOn = new Date(verifiedTransfer.timestampMs + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const note = `On-chain USDT ${quote.network} verified; tx ${txHash}`;
      const rows = await sql`
        WITH eligible_quote AS MATERIALIZED (
          SELECT id, user_id, pack FROM bg_crypto_quotes
          WHERE id = ${quoteId} AND user_id = ${user.id} AND status = 'pending'
          FOR UPDATE
        ), inserted_payment AS (
          INSERT INTO bg_payments
            (id, user_id, reference, paid_on, amount, charged_amount, currency, plan, billing_period, credits_granted, status, review_note)
          SELECT ${crypto.randomUUID()}, q.user_id, ${reference}, ${paidOn}::date, ${pack.price}, ${Number(quote.amount_usdt)}, 'USDT',
            ${pack.id}, ${pack.billingPeriod}, ${pack.credits}, 'pending', ${note}
          FROM eligible_quote q
          ON CONFLICT DO NOTHING
          RETURNING id, user_id
        ), verified_quote AS (
          UPDATE bg_crypto_quotes q
          SET status = 'verified', tx_hash = ${txHash}, payment_id = p.id
          FROM inserted_payment p
          WHERE q.id = ${quoteId} AND q.status = 'pending'
          RETURNING q.id
        )
        SELECT p.id FROM inserted_payment p
        JOIN verified_quote q ON q.id = ${quoteId}
      `;
      if (!rows.length) return json({ error: 'This transaction was already used, or there is another payment waiting for owner approval.' }, 409);
      return json({ success: true, status: 'pending', creditsGranted: pack.credits, paymentId: rows[0].id });
    }

        if (pathname === '/api/subscription' && request.method === 'POST') {
          const body = await readJson(request);
          const selected = checkoutCountryFrom(request, body);
          if (selected.error) return json({ error: selected.error }, selected.error === 'Choose a supported country.' ? 400 : 403);
          if (selected.country !== 'PH') return json({ error: 'QR payment is available for the Philippines only.' }, 403);
          let input;
          try { input = paymentInput(body); } catch(e) { return json({ error: e.message }, 400); }
          const rows = await sql`INSERT INTO bg_payments (id, user_id, reference, paid_on, amount, charged_amount, currency, plan, billing_period, credits_granted) VALUES (${crypto.randomUUID()}, ${user.id}, ${input.reference}, ${input.paidOn}, ${input.amount}, ${input.amount}, 'PHP', ${input.plan}, ${input.billingPeriod}, ${input.creditsGranted}) ON CONFLICT DO NOTHING RETURNING id, reference, status, plan, billing_period, amount, charged_amount, currency, credits_granted`;
          if (!rows.length) return json({ error: 'A request is already pending or this reference was already submitted. Check your payment history or contact support.' }, 409);
          return json({ payment: rows[0] }, 201);
        }
        if (pathname === '/api/admin/payments' && request.method === 'GET') {
          const payments = await sql`SELECT p.*, u.email, u.full_name FROM bg_payments p JOIN bg_users u ON u.id = p.user_id ORDER BY (p.status = 'pending') DESC, p.created_at DESC LIMIT 100`;
          const [totals] = await sql`SELECT COALESCE((SELECT SUM(amount) FROM bg_payments WHERE status='approved'),0)::float8 AS revenue,
            (SELECT COUNT(*)::int FROM bg_ai_actions WHERE status='completed') AS actions`;
          const revenue = Number(totals.revenue) || 0, aiActions = Number(totals.actions) || 0;
          const estimatedAiCost = Math.round(aiActions * 0.015 * 100) / 100;
          return json({ payments, summary: { approvedRevenue: revenue, aiActions, estimatedAiCost, estimatedNet: Math.round((revenue - estimatedAiCost) * 100) / 100 } });
        }
        const match = pathname.match(/^\/api\/admin\/payments\/([a-f0-9-]{36})$/);
        if (match && request.method === 'PATCH') {
          const body = await readJson(request);
          if (!body || !['approved','rejected'].includes(body.status) || body.verified !== true) return json({ error: 'Confirm that you checked the actual bank transaction first.' }, 400);
          const note = typeof body.note === 'string' ? body.note.trim().slice(0,300) : '';
          if (body.status === 'rejected' && !note) return json({ error: 'Please explain why this request is rejected.' }, 400);
          // Lock the user then the payment; one atomic statement grants the credit top-up (or legacy period) only once.
          const rows = body.status === 'approved' ? await sql`
            WITH locked_user AS MATERIALIZED (
              SELECT u.id, u.pro_until, u.premium_until, u.smart_ai_until FROM bg_users u JOIN bg_payments p ON p.user_id = u.id WHERE p.id = ${match[1]} FOR UPDATE OF u
            ), verified AS (
              UPDATE bg_payments p SET status = 'approved', review_note = ${note},
                credits_granted = CASE WHEN p.credits_granted > 0 THEN p.credits_granted
                  WHEN p.plan = 'starter' THEN 250 WHEN p.plan = 'sulit' THEN 750
                  WHEN p.plan = 'negosyo' THEN 1650 WHEN p.plan = 'pakyaw' THEN 3500
                  ELSE 0 END,
                pro_until = CASE WHEN p.plan IN ('starter','sulit','negosyo','pakyaw') THEN NULL
                  WHEN p.plan = 'smart_ai' THEN GREATEST(NOW(), lu.smart_ai_until) + INTERVAL '1 year'
                  WHEN p.plan = 'premium' THEN GREATEST(NOW(), lu.premium_until) + INTERVAL '1 year'
                  ELSE GREATEST(NOW(), lu.pro_until, lu.premium_until) + INTERVAL '1 month' END, updated_at = NOW()
              FROM locked_user lu WHERE p.id = ${match[1]} AND p.user_id = lu.id AND p.status = 'pending' RETURNING p.*
            ), granted AS (
              UPDATE bg_users u SET
                credits = u.credits + v.credits_granted,
                has_paid_topup = CASE WHEN v.credits_granted > 0 THEN TRUE ELSE u.has_paid_topup END,
                smart_ai_until = CASE WHEN v.plan = 'smart_ai' THEN v.pro_until ELSE u.smart_ai_until END,
                premium_until = CASE WHEN v.plan = 'premium' THEN v.pro_until ELSE u.premium_until END,
                pro_until = CASE WHEN v.plan = 'pro' THEN v.pro_until ELSE u.pro_until END,
                plan = 'paid'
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

    // Purchase History: reading past records is always allowed (read-only at 0 credits); saving charges 1 credit only if no AI was used in the session.
    if (pathname === '/api/purchases' || pathname.startsWith('/api/purchases/')) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
      try {
        const user = await getSessionUser();
        if (!user) return json({ error: 'Please log in again.' }, 401);
        if (pathname === '/api/purchases' && request.method === 'GET') {
          let period;
          try { period = periodInput(url.searchParams.get('year'), url.searchParams.get('month')); } catch (e) { return json({ error: e.message }, 400); }
          const yearRows = await sql`
            SELECT EXTRACT(MONTH FROM purchased_on)::int AS month, SUM(amount_paid)::float8 AS total, COUNT(*)::int AS count
            FROM bg_purchases WHERE user_id = ${user.id} AND purchased_on >= ${period.year + '-01-01'}::date AND purchased_on < ${(period.year + 1) + '-01-01'}::date
            GROUP BY 1`;
          const rows = await sql`
            SELECT id, to_char(purchased_on, 'YYYY-MM-DD') AS purchased_on, store_name, estimated_total::float8 AS estimated_total,
              amount_paid::float8 AS amount_paid, item_count, items, credits_charged, ai_used_in_session, created_at
            FROM bg_purchases WHERE user_id = ${user.id} AND purchased_on >= ${period.from}::date AND purchased_on < ${period.to}::date
            ORDER BY purchased_on DESC, created_at DESC LIMIT 501`;
          return json({ year: period.year, month: period.month, ...summarize(yearRows, period.month), purchases: rows.slice(0, 500), truncated: rows.length > 500 });
        }
        if (pathname === '/api/purchases' && request.method === 'POST') {
          let input;
          try { input = purchaseInput(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          const existing = await sql`SELECT user_id FROM bg_purchases WHERE id = ${input.id} LIMIT 1`;
          if (existing.length) {
            return existing[0].user_id === user.id
              ? json({ saved: true, id: input.id, amountPaid: input.amountPaid })
              : json({ error: 'This purchase could not be saved. Please try again.' }, 409);
          }
          const rows = await sql`
            WITH locked AS MATERIALIZED (
              SELECT u.id, u.credits, u.unlimited_credits, u.pro_until, u.premium_until, u.smart_ai_until,
                EXISTS(
                  SELECT 1 FROM bg_ai_actions a
                  WHERE a.user_id = u.id AND a.status = 'completed' AND a.destination = 'cart'
                    AND a.completed_at > COALESCE(u.last_purchase_saved_at, '-infinity'::timestamptz)
                ) AS ai_used,
                COALESCE(u.pro_until > NOW() OR u.premium_until > NOW() OR u.smart_ai_until > NOW(), FALSE) AS legacy_active
              FROM bg_users u WHERE u.id = ${user.id} FOR UPDATE
            ), charged AS (
              UPDATE bg_users u
              SET credits = u.credits - CASE WHEN l.ai_used OR l.legacy_active OR l.unlimited_credits THEN 0 ELSE 1 END,
                last_purchase_saved_at = NOW()
              FROM locked l
              WHERE u.id = l.id
                AND (l.ai_used OR l.legacy_active OR l.unlimited_credits OR l.credits >= 1)
                AND NOT EXISTS (SELECT 1 FROM bg_purchases p WHERE p.id = ${input.id})
              RETURNING u.id, l.ai_used, CASE WHEN l.ai_used OR l.legacy_active OR l.unlimited_credits THEN 0 ELSE 1 END AS cost
            )
            INSERT INTO bg_purchases (id, user_id, purchased_on, store_name, estimated_total, amount_paid, item_count, items, credits_charged, ai_used_in_session)
            SELECT ${input.id}, c.id, ${input.purchasedOn}::date, ${input.storeName}, ${input.estimatedTotal}, ${input.amountPaid}, ${input.items.length}, ${JSON.stringify(input.items)}::jsonb, c.cost, c.ai_used
            FROM charged c
            ON CONFLICT (id) DO NOTHING RETURNING id, credits_charged, ai_used_in_session`;
          if (rows.length) {
            return json({ saved: true, id: input.id, amountPaid: input.amountPaid, creditsCharged: Number(rows[0].credits_charged) || 0, aiUsedInSession: rows[0].ai_used_in_session === true }, 201);
          }
          const mine = await sql`SELECT id FROM bg_purchases WHERE id = ${input.id} AND user_id = ${user.id}`;
          if (mine.length) return json({ saved: true, id: input.id, amountPaid: input.amountPaid });
          return json({ error: 'Top up credits to save new purchases (1 credit when no AI was used). Past history remains viewable and Manual Cart is free!', upgrade: 'credits' }, 403);
        }
        const one = pathname.match(/^\/api\/purchases\/([a-f0-9-]{36})$/);
        if (one && request.method === 'DELETE') {
          if (!canUse(user, 'history')) return json({ error: 'Top up credits to delete or edit saved history. Past records remain viewable in read-only mode.', upgrade: 'credits' }, 403);
          const rows = await sql`DELETE FROM bg_purchases WHERE id = ${one[1]} AND user_id = ${user.id} RETURNING id`;
          return rows.length ? json({ deleted: true }) : json({ error: 'This record was not found. Refresh your history.' }, 404);
        }
        return json({ error: 'Not found' }, 404);
      } catch (e) {
        return json({ error: 'Purchase History is unavailable right now. Your cart was not changed; please try again.' }, 503);
      }
    }

    // My Store: viewing saved stock, sales and utang is always allowed (read-only at 0 credits); new actions require available credits.
    if (pathname === '/api/store' || pathname.startsWith('/api/store/')) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
      try {
        const user = await getSessionUser();
        if (!user) return json({ error: 'Please log in again.' }, 401);
        const today = manilaDate();
        const method = request.method;
        if (method !== 'GET' && !canUse(user, 'store')) {
          const activeAi = await sql`SELECT 1 FROM bg_ai_actions WHERE user_id = ${user.id} AND status = 'reserved' AND created_at > NOW() - INTERVAL '2 minutes' LIMIT 1`;
          if (!activeAi.length) {
            return json({ error: 'Top up credits to record new My Store transactions. Past records remain viewable in read-only mode.', upgrade: 'credits' }, 403);
          }
        }

        if (pathname === '/api/store' && method === 'GET') {
          const items = await sql`
            SELECT id, name, unit, cost::float8 AS cost, cash_price::float8 AS "cashPrice", credit_price::float8 AS "creditPrice",
              stock::float8 AS stock, low_at::float8 AS "lowAt"
            FROM bg_store_items WHERE user_id = ${user.id} ORDER BY name_key LIMIT 2000`;
          const customers = await sql`
            SELECT c.id, c.name,
              (COALESCE((SELECT SUM(s.total) FROM bg_store_sales s WHERE s.customer_id = c.id AND s.kind = 'credit'), 0)
               - COALESCE((SELECT SUM(p.amount) FROM bg_store_payments p WHERE p.customer_id = c.id), 0))::float8 AS balance
            FROM bg_store_customers c WHERE c.user_id = ${user.id} ORDER BY c.name_key LIMIT 2000`;
          const sales = await sql`
            SELECT id, item_name AS "itemName", unit, qty::float8 AS qty, unit_price::float8 AS "unitPrice", total::float8 AS total,
              profit::float8 AS profit, kind, customer_name AS "customerName", created_at AS "createdAt"
            FROM bg_store_sales WHERE user_id = ${user.id} AND sold_on = ${today}::date ORDER BY created_at DESC, id DESC LIMIT 300`;
          const [sums] = await sql`
            SELECT COALESCE(SUM(total) FILTER (WHERE sold_on = ${today}::date), 0)::float8 AS "todaySales",
              COALESCE(SUM(profit) FILTER (WHERE sold_on = ${today}::date), 0)::float8 AS "todayProfit",
              COALESCE(SUM(total) FILTER (WHERE sold_on = ${today}::date AND kind = 'cash'), 0)::float8 AS "todayCash",
              COALESCE(SUM(total) FILTER (WHERE sold_on = ${today}::date AND kind = 'credit'), 0)::float8 AS "todayCredit",
              COALESCE(SUM(total), 0)::float8 AS "monthSales", COALESCE(SUM(profit), 0)::float8 AS "monthProfit"
            FROM bg_store_sales WHERE user_id = ${user.id} AND sold_on >= ${today.slice(0, 8) + '01'}::date AND sold_on <= ${today}::date`;
          const [paid] = await sql`SELECT COALESCE(SUM(amount), 0)::float8 AS "todayCollected" FROM bg_store_payments WHERE user_id = ${user.id} AND paid_on = ${today}::date`;
          // Fast movers of the last 30 days, for the quick-tap buttons and for knowing what to buy again.
          const top = await sql`
            SELECT item_id AS "itemId", SUM(qty)::float8 AS qty FROM bg_store_sales
            WHERE user_id = ${user.id} AND sold_on > ${today}::date - 30 GROUP BY item_id ORDER BY SUM(qty) DESC LIMIT 12`;
          return json({ today, items, customers, sales, top, summary: { ...sums, ...paid } });
        }

        if (pathname === '/api/store/stock' && method === 'POST') {
          let input;
          try { input = stockInput(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          // The batch id makes a retry after a weak signal add the stock only once.
          const rows = await sql`
            WITH batch AS (
              INSERT INTO bg_store_batches (id, user_id) SELECT ${input.batchId}::text, u.id FROM bg_users u WHERE u.id = ${user.id}
              ON CONFLICT (id) DO NOTHING RETURNING user_id
            )
            INSERT INTO bg_store_items (id, user_id, name, name_key, unit, cost, cash_price, credit_price, stock)
            SELECT x.id, batch.user_id, x.name, x.key, x.unit, x.cost, x.cash, x.credit, x.qty
            FROM jsonb_to_recordset(${JSON.stringify(input.items)}::jsonb) AS x(id text, name text, key text, unit text, cost numeric, cash numeric, credit numeric, qty numeric)
            CROSS JOIN batch
            ON CONFLICT (user_id, name_key) DO UPDATE SET stock = bg_store_items.stock + EXCLUDED.stock, cost = EXCLUDED.cost,
              cash_price = EXCLUDED.cash_price, credit_price = EXCLUDED.credit_price, unit = EXCLUDED.unit, updated_at = NOW()
            RETURNING id`;
          if (rows.length) return json({ saved: true, count: rows.length }, 201);
          const mine = await sql`SELECT id FROM bg_store_batches WHERE id = ${input.batchId} AND user_id = ${user.id}`;
          return mine.length ? json({ saved: true, count: input.items.length }) : json({ error: 'This stock could not be saved. Please try again.' }, 409);
        }

        const item = pathname.match(/^\/api\/store\/items\/([a-f0-9-]{36})$/);
        if (item && method === 'PATCH') {
          let input;
          try { input = itemPatch(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          const clash = await sql`SELECT id FROM bg_store_items WHERE user_id = ${user.id} AND name_key = ${input.key} AND id <> ${item[1]}`;
          if (clash.length) return json({ error: 'Another item already has this name.' }, 409);
          const rows = await sql`
            UPDATE bg_store_items SET name = ${input.name}, name_key = ${input.key}, unit = ${input.unit}, cost = ${input.cost},
              cash_price = ${input.cashPrice}, credit_price = ${input.creditPrice}, stock = ${input.stock}, low_at = ${input.lowAt}, updated_at = NOW()
            WHERE id = ${item[1]} AND user_id = ${user.id} RETURNING id`;
          return rows.length ? json({ saved: true }) : json({ error: 'This item was not found. Refresh your stock.' }, 404);
        }
        if (item && method === 'DELETE') {
          const rows = await sql`DELETE FROM bg_store_items WHERE id = ${item[1]} AND user_id = ${user.id} RETURNING id`;
          return rows.length ? json({ deleted: true }) : json({ error: 'This item was not found. Refresh your stock.' }, 404);
        }

        if (pathname === '/api/store/sales' && method === 'POST') {
          let input;
          try { input = saleInput(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          const already = async () => (await sql`SELECT id FROM bg_store_sales WHERE id = ${input.lines[0].sale_id} AND user_id = ${user.id}`).length > 0;
          if (await already()) return json({ saved: true });
          let customerId = null, customerName = '';
          if (input.kind === 'credit') {
            const [customer] = await sql`
              INSERT INTO bg_store_customers (id, user_id, name, name_key)
              SELECT ${crypto.randomUUID()}::text, u.id, ${input.customerName}::text, ${input.customerKey}::text FROM bg_users u WHERE u.id = ${user.id}
              ON CONFLICT (user_id, name_key) DO UPDATE SET name_key = EXCLUDED.name_key RETURNING id, name`;
            customerId = customer.id; customerName = customer.name;
          }
          // One statement: every item must still be in stock records, stock is reduced and the sale is written, or nothing is.
          // Prices and capital come from the stock record, never from the browser.
          let rows;
          try {
            rows = await sql`
              WITH input AS (
                SELECT x.sale_id, x.item_id, x.qty FROM jsonb_to_recordset(${JSON.stringify(input.lines)}::jsonb) AS x(sale_id text, item_id text, qty numeric)
              ), sold AS (
                UPDATE bg_store_items i SET stock = GREATEST(0, i.stock - input.qty), updated_at = NOW()
                FROM input WHERE i.id = input.item_id AND i.user_id = ${user.id}
                  AND (SELECT COUNT(*) FROM input n JOIN bg_store_items k ON k.id = n.item_id AND k.user_id = ${user.id}) = (SELECT COUNT(*) FROM input)
                RETURNING input.sale_id, i.user_id, i.id AS item_id, i.name, i.unit, input.qty, i.cost,
                  CASE WHEN ${input.kind}::text = 'credit' THEN i.credit_price ELSE i.cash_price END AS price
              )
              INSERT INTO bg_store_sales (id, user_id, item_id, item_name, unit, qty, unit_cost, unit_price, total, profit, kind, customer_id, customer_name, sold_on)
              SELECT sale_id, user_id, item_id, name, unit, qty, cost, price, ROUND(price * qty, 2), ROUND(price * qty, 2) - ROUND(cost * qty, 2),
                ${input.kind}::text, ${customerId}::text, ${customerName}::text, ${today}::date FROM sold
              RETURNING total::float8 AS total, profit::float8 AS profit`;
          } catch (e) {
            // A second copy of the same request lost the race; the first one saved it.
            if (await already()) return json({ saved: true });
            throw e;
          }
          if (!rows.length) return json({ error: 'An item is no longer in your stock. Refresh and try again.' }, 409);
          const sum = key => Math.round(rows.reduce((s, r) => s + r[key], 0) * 100) / 100;
          return json({ saved: true, total: sum('total'), profit: sum('profit'), customerName }, 201);
        }

        // Undo a wrong entry: the stock goes back. An utang line that was already paid for cannot be removed.
        const sale = pathname.match(/^\/api\/store\/sales\/([a-f0-9-]{36}-\d{1,3})$/);
        if (sale && method === 'DELETE') {
          const [done] = await sql`
            WITH gone AS (
              DELETE FROM bg_store_sales s WHERE s.id = ${sale[1]} AND s.user_id = ${user.id} AND (s.kind = 'cash' OR
                (SELECT COALESCE(SUM(o.total), 0) FROM bg_store_sales o WHERE o.customer_id = s.customer_id AND o.kind = 'credit') - s.total
                >= (SELECT COALESCE(SUM(p.amount), 0) FROM bg_store_payments p WHERE p.customer_id = s.customer_id))
              RETURNING s.item_id, s.qty
            ), back AS (
              UPDATE bg_store_items i SET stock = i.stock + gone.qty, updated_at = NOW() FROM gone WHERE i.id = gone.item_id AND i.user_id = ${user.id} RETURNING i.id
            ) SELECT (SELECT COUNT(*) FROM gone)::int AS removed, (SELECT COUNT(*) FROM back)::int AS restocked`;
          if (done.removed) return json({ deleted: true });
          const there = await sql`SELECT id FROM bg_store_sales WHERE id = ${sale[1]} AND user_id = ${user.id}`;
          return there.length ? json({ error: 'This utang was already paid for, so it cannot be removed.' }, 409) : json({ error: 'This entry was not found. Refresh the list.' }, 404);
        }

        const customer = pathname.match(/^\/api\/store\/customers\/([a-f0-9-]{36})(\/payments)?$/);
        if (customer && !customer[2] && method === 'GET') {
          const entries = await sql`
            SELECT * FROM (
              SELECT 'credit' AS type, id, to_char(sold_on, 'YYYY-MM-DD') AS date, item_name AS "itemName", qty::float8 AS qty, total::float8 AS amount, created_at
              FROM bg_store_sales WHERE customer_id = ${customer[1]} AND user_id = ${user.id} AND kind = 'credit'
              UNION ALL
              SELECT 'payment', id, to_char(paid_on, 'YYYY-MM-DD'), '', 0, amount::float8, created_at
              FROM bg_store_payments WHERE customer_id = ${customer[1]} AND user_id = ${user.id}
            ) e ORDER BY created_at DESC LIMIT 300`;
          return json({ entries });
        }
        if (customer && customer[2] && method === 'POST') {
          let input;
          try { input = utangPaymentInput(await readJson(request)); } catch (e) { return json({ error: e.message }, 400); }
          // A payment can never be more than what the person still owes.
          const rows = await sql`
            INSERT INTO bg_store_payments (id, user_id, customer_id, amount, paid_on)
            SELECT ${input.id}::text, c.user_id, c.id, ${input.amount}::numeric, ${today}::date FROM bg_store_customers c
            WHERE c.id = ${customer[1]} AND c.user_id = ${user.id} AND ${input.amount}::numeric <=
              COALESCE((SELECT SUM(s.total) FROM bg_store_sales s WHERE s.customer_id = c.id AND s.kind = 'credit'), 0)
              - COALESCE((SELECT SUM(p.amount) FROM bg_store_payments p WHERE p.customer_id = c.id), 0)
            ON CONFLICT (id) DO NOTHING RETURNING id`;
          if (rows.length) return json({ saved: true, amount: input.amount }, 201);
          const mine = await sql`SELECT id FROM bg_store_payments WHERE id = ${input.id} AND user_id = ${user.id}`;
          return mine.length ? json({ saved: true, amount: input.amount }) : json({ error: 'The payment is more than the remaining utang, or this person was not found.' }, 400);
        }
        return json({ error: 'Not found' }, 404);
      } catch (e) {
        return json({ error: 'My Store is unavailable right now. Nothing was changed; please try again.' }, 503);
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
      let registrationCredits = FREE_TASTE_CREDITS;
      if (body.voiceTicket) {
        const validVoiceTicket = await verifyAuthVoiceTicket(env.GEMINI_API_KEY, body.voiceTicket, cleanEmail);
        if (!validVoiceTicket) {
          return new Response(JSON.stringify({ error: 'The voice registration check expired. Repeat the email with the mic or register manually.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
          });
        }
        registrationCredits -= CREDIT_COSTS.voice;
      }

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
        const userPlan = 'free'; // New sign-ups receive 25 non-expiring Free Taste credits.

        const inserted = await sql`
          INSERT INTO bg_users (full_name, email, password_hash, plan, credits, has_paid_topup, sponsor_id, smart_ai_trial_started_at, smart_ai_trial_expires_at)
          VALUES (${cleanName}, ${cleanEmail}, ${passwordHash}, ${userPlan}, ${registrationCredits}, FALSE,
            CASE WHEN ${cleanEmail}='jdabblogger@gmail.com' THEN NULL ELSE COALESCE(
              (SELECT id FROM bg_users WHERE referral_code = ${referralCode(body.referralCode)}),
              (SELECT id FROM bg_users WHERE LOWER(TRIM(email))='jdabblogger@gmail.com')
            ) END, NOW(), NULL)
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
      return Response.json({ error: 'Credits require a verified top-up payment. Open Account > Buy Credits.' }, { status: 403 });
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

export default worker;
