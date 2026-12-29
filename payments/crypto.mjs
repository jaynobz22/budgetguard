export const CRYPTO_NETWORKS = Object.freeze({
  trc20: Object.freeze({
    label: 'USDT · TRC20',
    address: 'TJJFKRTBpQHfXTYZJykKr9gXA8UqkBKiNi',
    token: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    qr: '/crypto-trc20-qr.png',
  }),
  solana: Object.freeze({
    label: 'USDT · Solana',
    address: '4MnZXC8TZ3rYSCQw268ZQiHfMQaCk6fwAbEkWMqwuML',
    token: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    qr: '/crypto-solana-qr.png',
  }),
});

export const REDOTPAY_REFERRAL_URL = 'https://url.hk/i/en/k3vqn';
export const REDOTPAY_REFERRAL_CODE = 'k3vqn';
export const CRYPTO_QUOTE_TTL_MINUTES = 15;
export const CRYPTO_ELIGIBLE_PACKS = Object.freeze(['starter', 'sulit', 'negosyo', 'pakyaw']);

export function normalizeCryptoHash(network, value) {
  const hash = typeof value === 'string' ? value.trim() : '';
  if (network === 'trc20' && /^[a-fA-F0-9]{64}$/.test(hash)) return hash.toLowerCase();
  if (network === 'solana' && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(hash)) return hash;
  return '';
}

export function cryptoQuoteAmount(packPricePhp, phpPerUsdt) {
  if (!Number.isFinite(packPricePhp) || packPricePhp <= 0 ||
      !Number.isFinite(phpPerUsdt) || phpPerUsdt <= 0) {
    throw new Error('A valid eligible pack price and latest USD/PHP rate are required.');
  }
  return Math.ceil((packPricePhp / phpPerUsdt) * 100 - 1e-8) / 100;
}

function tokenAmount(balances, address) {
  return balances.reduce((sum, balance) => {
    if (balance.owner !== address || balance.mint !== CRYPTO_NETWORKS.solana.token ||
        balance.uiTokenAmount?.decimals !== 6 || !/^\d+$/.test(String(balance.uiTokenAmount?.amount ?? ''))) {
      return sum;
    }
    return sum + BigInt(balance.uiTokenAmount.amount);
  }, 0n);
}

export function inspectSolanaUsdtTransaction(payload, signature, address) {
  const transaction = payload?.result;
  const meta = transaction?.meta;
  if (!transaction || !meta || meta.err !== null ||
      !transaction.transaction?.signatures?.includes(signature) ||
      !Number.isSafeInteger(transaction.blockTime)) return null;

  const pre = tokenAmount(meta.preTokenBalances || [], address);
  const post = tokenAmount(meta.postTokenBalances || [], address);
  const received = post - pre;
  return received > 0n ? { receivedMicroUsdt: received, timestampMs: transaction.blockTime * 1000 } : null;
}

export function inspectTronUsdtEvents(payload, transactionId, address) {
  const matches = (Array.isArray(payload?.data) ? payload.data : []).filter(event =>
    event.event_name === 'Transfer' &&
    event.contract_address === CRYPTO_NETWORKS.trc20.token &&
    event.result?.to === address &&
    (!event.transaction_id || event.transaction_id.toLowerCase() === transactionId.toLowerCase()) &&
    /^\d+$/.test(String(event.result?.value ?? '')) &&
    Number.isFinite(event.block_timestamp)
  );
  if (matches.length === 0) return null;

  const receivedMicroUsdt = matches.reduce((sum, event) => sum + BigInt(event.result.value), 0n);
  return receivedMicroUsdt > 0n
    ? { receivedMicroUsdt, timestampMs: Math.max(...matches.map(event => event.block_timestamp)) }
    : null;
}

export function receivedAmountCoversPack(receivedMicroUsdt, phpPerUsdt, packPricePhp) {
  if (typeof receivedMicroUsdt !== 'bigint' || receivedMicroUsdt <= 0n ||
      !Number.isFinite(phpPerUsdt) || phpPerUsdt <= 0 ||
      !Number.isFinite(packPricePhp) || packPricePhp <= 0) {
    return false;
  }
  const receivedPhp = Number(receivedMicroUsdt) / 1_000_000 * phpPerUsdt;
  return receivedPhp + 1e-8 >= packPricePhp;
}
