import { canUse } from '../payments/rules.mjs';
import { manilaDate, sellPrices, itemPatch, storeKey } from '../store/rules.mjs';
import { matchItem } from '../store/speech.mjs';
import { scanInput, voiceInput, cartInput, scanResult, voiceResult, stockLines, exactCustomer, ESTIMATED_AI_COST } from './rules.mjs';
import { callGemini } from './gemini.mjs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const publicItem = row => ({ id: row.id, name: row.name, qty: Number(row.qty), unitPrice: Number(row.unit_price ?? row.unitPrice), unit: row.unit,
  subtotal: Math.round(Number(row.qty) * Number(row.unit_price ?? row.unitPrice) * 100) / 100 });
const allowed = (user, feature) => canUse(user.aiTrial ? 'smart_ai_trial' : user.plan, feature);

async function insertCartItems(sql, userId, items) {
  const rows = items.map(item => ({ id: crypto.randomUUID(), name: item.name, qty: item.qty, unitPrice: item.unitPrice, unit: item.unit || 'pcs' }));
  if (!rows.length) return [];
  const inserted = await sql`
    INSERT INTO bg_cart_items(id,user_id,name,qty,unit_price,unit)
    SELECT x.id,${userId},x.name,x.qty,x."unitPrice",x.unit FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS x(id text,name text,qty numeric,"unitPrice" numeric,unit text)
    RETURNING id,name,qty,unit_price,unit`;
  return inserted.map(publicItem);
}

export async function handleCart(request, sql, user) {
  if (request.method === 'GET') {
    const rows = await sql`SELECT id,name,qty,unit_price,unit FROM bg_cart_items WHERE user_id=${user.id} ORDER BY created_at,id LIMIT 300`;
    return json({ items: rows.map(publicItem) });
  }
  if (request.method === 'PUT') {
    let input; try { input = cartInput(await request.json()); } catch (e) { return json({ error: e.message }, 400); }
    await sql`
      WITH incoming AS (
        SELECT * FROM jsonb_to_recordset(${JSON.stringify(input.items)}::jsonb)
          AS x(id text,name text,qty numeric,"unitPrice" numeric,unit text)
      ), removed AS (DELETE FROM bg_cart_items WHERE user_id=${user.id})
      INSERT INTO bg_cart_items(id,user_id,name,qty,unit_price,unit)
      SELECT x.id,${user.id},x.name,x.qty,x."unitPrice",x.unit FROM incoming x
      ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,qty=EXCLUDED.qty,unit_price=EXCLUDED.unit_price,unit=EXCLUDED.unit,updated_at=NOW()
        WHERE bg_cart_items.user_id=${user.id}`;
    return json({ saved: true, count: input.items.length });
  }
  return json({ error: 'Not found' }, 404);
}

async function reserve(sql, user, input, kind, destination) {
  const [existing] = await sql`SELECT status,result,created_at FROM bg_ai_actions WHERE user_id=${user.id} AND request_id=${input.requestId} LIMIT 1`;
  if (existing?.status === 'completed' && existing.result) return { replay: existing.result };
  if (existing?.status === 'reserved' && Date.parse(existing.created_at) > Date.now() - 120000) throw Object.assign(new Error('This AI request is already being processed.'), { status: 409 });
  if (existing) await sql`DELETE FROM bg_ai_actions WHERE user_id=${user.id} AND request_id=${input.requestId} AND status IN ('reserved','failed')`;
  const rows = await sql`
    WITH locked AS MATERIALIZED (SELECT id,smart_ai_until,smart_ai_trial_expires_at FROM bg_users WHERE id=${user.id} FOR UPDATE),
    usage AS (
      SELECT l.id,
        (SELECT COUNT(*)::int FROM bg_ai_actions a WHERE a.user_id=l.id AND a.status IN ('reserved','completed')) AS trial_uses,
        (SELECT COUNT(*)::int FROM bg_ai_actions a WHERE a.user_id=l.id AND a.usage_date=${manilaDate()}::date AND a.status IN ('reserved','completed')) AS daily_uses,
        l.smart_ai_until,l.smart_ai_trial_expires_at FROM locked l
    )
    INSERT INTO bg_ai_actions(id,user_id,request_id,kind,destination,usage_date)
    SELECT ${crypto.randomUUID()},id,${input.requestId},${kind},${destination},${manilaDate()}::date FROM usage u
    WHERE (u.smart_ai_until>NOW() AND u.daily_uses<100)
      OR (COALESCE(u.smart_ai_until<=NOW(),TRUE) AND u.smart_ai_trial_expires_at>NOW() AND u.trial_uses<25)
    ON CONFLICT DO NOTHING RETURNING id`;
  if (!rows.length) throw Object.assign(new Error('Your SMART AI Free Taste or daily allowance has ended. Upgrade or wait for the next day.'), { status: 403 });
  return { reserved: true };
}

async function complete(sql, user, requestId, model, result) {
  await sql`UPDATE bg_ai_actions SET status='completed',model=${model},estimated_cost=${ESTIMATED_AI_COST},result=${JSON.stringify(result)}::jsonb,completed_at=NOW()
    WHERE user_id=${user.id} AND request_id=${requestId} AND status='reserved'`;
  return json(result);
}
async function fail(sql, user, requestId) {
  await sql`UPDATE bg_ai_actions SET status='failed',completed_at=NOW() WHERE user_id=${user.id} AND request_id=${requestId} AND status='reserved'`;
}

export async function handleAi(request, env, ctx, sql, user, token, internal) {
  if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
  const kind = request.url.includes('/api/ai/scan') ? 'scan' : 'voice';
  const feature = kind === 'scan' ? 'ai_camera' : 'ai_voice';
  if (!allowed(user, feature)) return json({ error: 'This feature needs an active SMART AI plan or Free Taste.', upgrade: 'smart_ai' }, 403);
  let input;
  try { input = kind === 'scan' ? scanInput(await request.json()) : voiceInput(await request.json()); }
  catch (e) { return json({ error: e.message }, 400); }
  const destination = kind === 'scan' ? input.destination : input.mode;
  if (destination === 'store' && !canUse(user.plan, 'store')) return json({ error: 'My Store AI needs SMART AI or an active Premium plan during your Free Taste.', upgrade: 'smart_ai' }, 403);
  let reservation;
  try { reservation = await reserve(sql, user, input, kind, destination); }
  catch (e) { return json({ error: e.message, upgrade: e.status === 403 ? 'smart_ai' : undefined }, e.status || 503); }
  if (reservation.replay) return json({ ...reservation.replay, replay: true });

  let model;
  try {
    const response = await callGemini(env, kind, input, { fetchImpl: env.__geminiFetch || fetch, sleepImpl: env.__geminiSleep });
    model = response.model;
    if (kind === 'scan') {
      const parsed = scanResult(response.payload);
      if (!parsed.saved) return await complete(sql, user, input.requestId, model, parsed);
      if (destination === 'cart') {
        const [item] = await insertCartItems(sql, user.id, [{ name: parsed.itemName, qty: parsed.quantity, unitPrice: parsed.price, unit: 'pcs' }]);
        return await complete(sql, user, input.requestId, model, { saved: true, kind, destination, item, message: `${item.name} added to your grocery cart.` });
      }
      const saved = await internal('/api/store/stock', { id: input.requestId, items: [{ name: parsed.itemName, qty: parsed.quantity, unitPrice: parsed.price, unit: 'pcs' }], cashMarkup: input.cashMarkup ?? 20, creditExtra: input.creditExtra ?? 5 }, token);
      const result = { saved: saved.ok, kind, destination, message: saved.ok ? `${parsed.itemName} added to My Store stock.` : saved.data.error || 'The stock was not saved.' };
      await complete(sql, user, input.requestId, model, result);
      return json(result, saved.ok ? 200 : saved.status);
    }

    const parsed = voiceResult(response.payload);
    if (!parsed.saved) return await complete(sql, user, input.requestId, model, { ...parsed, kind, destination });
    if (input.mode === 'cart') {
      if (parsed.action === 'shopping_settings') {
        const s = parsed.settings;
        const usesReseller = s.resellerEnabled !== undefined || s.cashMarkup !== undefined || s.creditExtra !== undefined;
        if (usesReseller && !canUse(user.plan, 'reseller')) {
          return await complete(sql, user, input.requestId, model, { saved: false, kind, destination, upgrade: 'premium', message: 'Reseller Mode & markup settings need Premium or SMART AI. Nothing was changed.' });
        }
        return await complete(sql, user, input.requestId, model, {
          saved: false, needsConfirmation: true, kind, destination, action: 'shopping_settings',
          requestId: input.requestId, settings: s, message: parsed.message || 'I-confirm ang pagbabago sa shopping settings.',
        });
      }
      if (parsed.action !== 'cart_add') return await complete(sql, user, input.requestId, model, { saved: false, kind, destination, message: 'That command belongs in My Store. Nothing was saved.' });
      const items = await insertCartItems(sql, user.id, parsed.items);
      return await complete(sql, user, input.requestId, model, { saved: true, kind, destination, items, message: `${items.length} ${items.length === 1 ? 'item' : 'items'} added to your grocery cart.` });
    }
    if (parsed.action === 'cart_add' || parsed.action === 'shopping_settings') return await complete(sql, user, input.requestId, model, { saved: false, kind, destination, message: 'Use Shopping mode for grocery and budget commands. Nothing was saved.' });
    if (parsed.action === 'store_stock_add') {
      const existing = await sql`SELECT name_key, stock::float8 AS stock FROM bg_store_items WHERE user_id=${user.id} LIMIT 2000`;
      const byKey = new Map(existing.map(r => [r.name_key, Number(r.stock)]));
      const previewItems = parsed.items.map(it => {
        const prices = sellPrices(it.unitPrice, input.cashMarkup, input.creditExtra);
        const key = storeKey(it.name);
        return { ...it, ...prices, existingStock: byKey.has(key) ? byKey.get(key) : null };
      });
      return await complete(sql, user, input.requestId, model, {
        saved: false, needsConfirmation: true, kind, destination, action: 'store_stock_add',
        requestId: input.requestId, cashMarkup: input.cashMarkup, creditExtra: input.creditExtra,
        items: previewItems, message: parsed.message || 'I-confirm ang idadagdag na stock.',
      });
    }
    if (parsed.action === 'store_item_edit') {
      const items = await sql`SELECT id, name, unit, cost::float8 AS cost, cash_price::float8 AS "cashPrice", credit_price::float8 AS "creditPrice", stock::float8 AS stock, low_at::float8 AS "lowAt" FROM bg_store_items WHERE user_id=${user.id} ORDER BY name LIMIT 2000`;
      const matched = matchItem(parsed.targetName, items);
      if (!matched) throw new Error(`No unique stock item named “${parsed.targetName}” was found. Nothing was saved.`);
      const merged = { name: matched.name, unit: matched.unit, cost: matched.cost, cashPrice: matched.cashPrice, creditPrice: matched.creditPrice, stock: matched.stock, lowAt: matched.lowAt, ...parsed.patch };
      const after = itemPatch(merged);
      if (items.some(other => other.id !== matched.id && storeKey(other.name) === after.key)) {
        throw new Error('Another item already has this name. Nothing was saved.');
      }
      return await complete(sql, user, input.requestId, model, {
        saved: false, needsConfirmation: true, kind, destination, action: 'store_item_edit',
        requestId: input.requestId, itemId: matched.id, before: matched, after, patch: parsed.patch,
        message: parsed.message || `I-confirm ang pagbabago sa ${matched.name}.`,
      });
    }
    let saved;
    if (parsed.action === 'utang_payment') {
      const customers = await sql`SELECT id,name FROM bg_store_customers WHERE user_id=${user.id} ORDER BY name LIMIT 2000`;
      const customer = exactCustomer(parsed.customerName, customers);
      saved = await internal(`/api/store/customers/${customer.id}/payments`, { id: input.requestId, amount: parsed.amount }, token);
    } else {
      const items = await sql`SELECT id,name FROM bg_store_items WHERE user_id=${user.id} ORDER BY name LIMIT 2000`;
      const lines = stockLines(parsed.items, items);
      saved = await internal('/api/store/sales', { id: input.requestId, kind: parsed.action === 'credit_sale' ? 'credit' : 'cash', customerName: parsed.customerName || '', lines }, token);
    }
    const result = { saved: saved.ok, kind, destination, action: parsed.action, message: saved.ok ? (parsed.message || 'Your store command was saved.') : saved.data.error || 'The store command was not saved.' };
    await complete(sql, user, input.requestId, model, result);
    return json(result, saved.ok ? 200 : saved.status);
  } catch (e) {
    // A readable Gemini response was consumed even when its data was not safe to save.
    if (model) {
      const result = { saved: false, kind, destination, message: e.message || 'The AI answer was not safe to save. Nothing was changed.' };
      await complete(sql, user, input.requestId, model, result);
      return json(result, 422);
    }
    await fail(sql, user, input.requestId);
    return json({ error: e.message || 'SMART AI is unavailable. Nothing was saved.' }, e.status || 503);
  }
}
