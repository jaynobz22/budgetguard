export const MIN_PAYOUT = 500;
export const AFFILIATE_RATES = Object.freeze({ level1: 0.15, level2: 0.05 });
export function creditPackCommissions(amount) {
  const n = Number(amount) || 0;
  return [Math.round(n * AFFILIATE_RATES.level1 * 100) / 100, Math.round(n * AFFILIATE_RATES.level2 * 100) / 100];
}
export const COMMISSIONS = Object.freeze({
  starter: creditPackCommissions(100),
  sulit: creditPackCommissions(250),
  negosyo: creditPackCommissions(500),
  pakyaw: creditPackCommissions(1000),
  pro: [10, 5],
  premium: [250, 50],
});
export function referralCode(value) { return typeof value === 'string' && /^BG-[A-F0-9]{20}$/.test(value.toUpperCase()) ? value.toUpperCase() : null; }
export function payoutInput(body) {
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount < MIN_PAYOUT || amount > 10000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) throw new Error('Request at least ₱500, using no more than two decimal places.');
  const name = typeof body?.recipientName === 'string' ? body.recipientName.trim() : '';
  if (name.length < 2 || name.length > 100) throw new Error('Enter the account name shown by your payment app.');
  const qr = typeof body?.qr === 'string' ? body.qr : '';
  const match = qr.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || qr.length > 410000) throw new Error('Upload a PNG or JPG payout QR smaller than 300 KB.');
  let bytes; try { bytes = atob(match[2]); } catch { throw new Error('The QR image could not be read.'); }
  if (bytes.length > 307200 || bytes.length < 20 || (match[1] === 'png' ? !bytes.startsWith('\x89PNG\r\n\x1a\n') : !bytes.startsWith('\xff\xd8\xff'))) throw new Error('Upload a valid PNG or JPG QR smaller than 300 KB.');
  return { amount, recipientName: name, qr };
}
