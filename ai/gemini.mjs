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
    action: {
      type: 'STRING',
      enum: ['cart_add', 'shopping_settings', 'cash_sale', 'credit_sale', 'utang_payment', 'store_stock_add', 'store_item_edit', 'clarification'],
    },
    confidence: { type: 'NUMBER' }, message: { type: 'STRING' }, customer_name: { type: 'STRING' }, amount: { type: 'NUMBER' },
    items: { type: 'ARRAY', items: { type: 'OBJECT', required: ['name', 'qty', 'unit_price'], properties: {
      name: { type: 'STRING' }, qty: { type: 'NUMBER' }, unit_price: { type: 'NUMBER' }, unit: { type: 'STRING' },
    } } },
    budget: { type: 'NUMBER' }, warning_buffer: { type: 'NUMBER' }, store_name: { type: 'STRING' },
    reseller_enabled: { type: 'BOOLEAN' }, cash_markup: { type: 'NUMBER' }, credit_extra: { type: 'NUMBER' },
    target_name: { type: 'STRING' }, new_name: { type: 'STRING' },
    cost: { type: 'NUMBER' }, cash_price: { type: 'NUMBER' }, credit_price: { type: 'NUMBER' },
    stock: { type: 'NUMBER' }, low_at: { type: 'NUMBER' }, unit: { type: 'STRING' },
  },
};
const authDetailsSchema = {
  type: 'OBJECT', required: ['fullName', 'email', 'registerIntent', 'confidence'],
  properties: {
    fullName: { type: 'STRING' },
    email: { type: 'STRING' },
    registerIntent: { type: 'BOOLEAN' },
    confidence: { type: 'NUMBER' },
  },
};
const authLoginSchema = {
  type: 'OBJECT', required: ['intent', 'email', 'confidence'],
  properties: {
    intent: { type: 'STRING', enum: ['login', 'other'] },
    email: { type: 'STRING' },
    confidence: { type: 'NUMBER' },
  },
};

function bodyFor(kind, input) {
  if (kind === 'auth' && input.stage === 'login') return {
    contents: [{ role: 'user', parts: [{ text:
      `Interpret this browser speech-recognition transcript from a login screen. Understand natural Tagalog, Taglish, Bisaya/Cebuano, English, or mixed phrasing; do not require a fixed command. Decide whether the user is asking to log into an account. They may speak the target email in the same sentence, for example "i-login mo ako sa account na maria at gmail dot com". Return intent "login" only when the transcript clearly requests sign-in or is a clearly dictated email on this login screen. Extract only the requested email, converting spoken "at" to @ and "dot" to ., joining clearly spelled letters, and omitting obvious dictation filler. If the user asks to log in without naming an email, return an empty email so the browser-filled email can be used. Do not invent or guess an email. For unrelated or unclear speech, return intent "other" and confidence below 0.7. Never request or return a password; the password stays in the browser form.\nTranscript: ${input.transcript}`,
    }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: authLoginSchema, temperature: 0 },
  };
  if (kind === 'auth' && input.stage === 'details') return {
    contents: [{ role: 'user', parts: [
      { text: 'Listen to this signup recording. Understand natural Tagalog, Taglish, Bisaya/Cebuano, English, or mixed speech without requiring fixed words or order. Extract only a clearly spoken full name and email address, putting each into its matching field regardless of which was said first. Either field may be empty if it was not spoken. Preserve the name and its original script. For email, convert spoken "at" to @ and "dot" to ., join clearly spelled letters, and omit only obvious dictation filler. Never guess missing details. Also set registerIntent=true only if the speaker clearly asks to create or submit the account in any natural wording; otherwise false. Ignore and never return passwords or other sensitive information. If the audio is unclear or unrelated, use low confidence.' },
      { inlineData: { mimeType: input.audioMime, data: input.audioBase64 } },
    ] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: authDetailsSchema, temperature: 0 },
  };
  if (kind === 'scan') return {
    contents: [{ role: 'user', parts: [
      { text: 'Read one grocery product and its visible shelf price tag. Return item_name, the visible unit price in PHP, and quantity (default 1 only when one product is clearly shown). Set clear=false and confidence below 0.75 if either product or price is uncertain, if multiple prices are possible, or if no item is visible. Never invent a brand, product, or price.' },
      { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } },
    ] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: scanSchema, temperature: 0 },
  };
  const modeRules = input.mode === 'store'
    ? `Only store actions (cash_sale, credit_sale, utang_payment, store_stock_add, store_item_edit) or clarification are allowed.
- Use store_stock_add when adding new stock or restocking items with capital/puhunan: put each item in items with name, qty, unit_price as the capital/puhunan per unit, and optional unit; ask clarification if quantity or capital is missing.
- Use store_item_edit when updating an existing store item's name, cost/puhunan, cash_price, credit_price (utang price), stock count, or low_at alert threshold: set target_name to the item name and include ONLY the fields being changed (new_name, cost, cash_price, credit_price, stock, low_at, unit). Omit unchanged fields.`
    : `Only cart_add, shopping_settings, or clarification is allowed.
- Use shopping_settings when setting budget limit, warning buffer, active store/branch name, or reseller mode and markup percentages (cash_markup, credit_extra). Include ONLY the fields actually mentioned by the user (budget, warning_buffer, store_name, reseller_enabled, cash_markup, credit_extra) and omit unmentioned fields.`;
  const instruction = `Understand a casual Taglish, Tagalog, Bisaya/Cebuano, or English BudgetGuard command without requiring keywords. Choose exactly one action: cart_add for grocery items with quantities and shelf unit prices; shopping_settings for budget, store name, warning buffer, or reseller mode/markups; cash_sale for store items sold cash; credit_sale for store items taken as utang with a customer name; utang_payment for a named customer's payment amount; store_stock_add for adding store stock with capital/puhunan; store_item_edit for editing an existing store item's price, cost, stock, or low-stock alert; or clarification when details are missing or ambiguous. Do not invent prices for store sales or capital for stock. Always include items (empty array [] when not applicable), customer_name ("" when not applicable), amount (0 when not applicable), a short user-safe message, and confidence 0-1. ${modeRules}`;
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
