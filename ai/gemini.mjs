const PRIMARY = 'gemini-3.5-flash-lite';
const FALLBACK = 'gemini-3.1-flash-lite';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const scanSchema = {
  type: 'OBJECT', required: ['item_name', 'price', 'quantity', 'clear', 'confidence'],
  properties: {
    item_name: { type: 'STRING' }, price: { type: 'NUMBER' }, quantity: { type: 'NUMBER' },
    clear: { type: 'BOOLEAN' }, confidence: { type: 'NUMBER' },
  },
};
const voiceSchema = {
  type: 'OBJECT', required: ['action', 'confidence', 'message', 'items', 'customer_name', 'amount'],
  properties: {
    action: { type: 'STRING', enum: ['cart_add', 'cash_sale', 'credit_sale', 'utang_payment', 'clarification'] },
    confidence: { type: 'NUMBER' }, message: { type: 'STRING' }, customer_name: { type: 'STRING' }, amount: { type: 'NUMBER' },
    items: { type: 'ARRAY', items: { type: 'OBJECT', required: ['name', 'qty', 'unit_price'], properties: {
      name: { type: 'STRING' }, qty: { type: 'NUMBER' }, unit_price: { type: 'NUMBER' },
    } } },
  },
};

function bodyFor(kind, input) {
  if (kind === 'scan') return {
    contents: [{ role: 'user', parts: [
      { text: 'Read one grocery product and its visible shelf price tag. Return item_name, the visible unit price in PHP, and quantity (default 1 only when one product is clearly shown). Set clear=false and confidence below 0.75 if either product or price is uncertain, if multiple prices are possible, or if no item is visible. Never invent a brand, product, or price.' },
      { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } },
    ] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: scanSchema, temperature: 0 },
  };
  const instruction = `Understand a casual Taglish, Tagalog, Bisaya/Cebuano, or English BudgetGuard command without requiring keywords. Choose exactly one action: cart_add for grocery items with quantities and shelf unit prices; cash_sale for store items sold cash; credit_sale for store items taken as utang with a customer name; utang_payment for a named customer's payment amount; or clarification when details are missing or ambiguous. Do not invent prices for store sales. Return items with name, qty and unit_price (0 for store actions), customer_name and amount (0 when not applicable), a short user-safe message, and confidence 0–1. ${input.mode === 'store' ? 'Only store actions are allowed.' : 'Only cart_add or clarification is allowed.'}`;
  const parts = [{ text: instruction }];
  if (input.audioBase64) parts.push({ inlineData: { mimeType: input.audioMime, data: input.audioBase64 } });
  else parts.push({ text: `Spoken transcript: ${input.transcript}` });
  return { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: voiceSchema, temperature: 0 } };
}

export async function callGemini(env, kind, input, { fetchImpl = fetch, sleepImpl = wait } = {}) {
  if (typeof env.GEMINI_API_KEY !== 'string' || env.GEMINI_API_KEY.length < 20) {
    const error = new Error('SMART AI is not configured yet. Please contact support.'); error.status = 503; throw error;
  }
  let rateRetried = false;
  for (const model of [PRIMARY, FALLBACK]) {
    for (;;) {
      let response;
      try {
        response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify(bodyFor(kind, input)),
          signal: AbortSignal.timeout(25000),
        });
      } catch {
        const error = new Error('SMART AI could not connect. Nothing was saved.'); error.status = 503; throw error;
      }
      if (response.ok) return { payload: await response.json(), model };
      if (response.status === 429 && model === PRIMARY && !rateRetried) {
        rateRetried = true; await sleepImpl(2000); continue;
      }
      if ((response.status === 429 || response.status === 503 || response.status === 404) && model === PRIMARY) break;
      const error = new Error(response.status === 429 ? 'SMART AI is busy right now. Please try again shortly.' : 'SMART AI is unavailable right now. Nothing was saved.');
      error.status = response.status === 429 ? 429 : 503; throw error;
    }
  }
  const error = new Error('SMART AI is busy right now. Please try again shortly.'); error.status = 503; throw error;
}
