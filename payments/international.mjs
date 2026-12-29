export const PAYMENT_COUNTRIES = Object.freeze([
  Object.freeze({ id: 'PH', label: 'Philippines', currency: 'PHP', checkout: true }),
  Object.freeze({ id: 'US', label: 'United States', currency: 'USD', checkout: true }),
  Object.freeze({ id: 'RU', label: 'Russia', currency: 'RUB', checkout: false }),
  Object.freeze({ id: 'ES', label: 'Spain', currency: 'EUR', checkout: true }),
  Object.freeze({ id: 'FR', label: 'France', currency: 'EUR', checkout: true }),
  Object.freeze({ id: 'SA', label: 'Saudi Arabia', currency: 'SAR', checkout: true }),
  Object.freeze({ id: 'AE', label: 'United Arab Emirates', currency: 'AED', checkout: true }),
  Object.freeze({ id: 'EG', label: 'Egypt', currency: 'EGP', checkout: true }),
  Object.freeze({ id: 'IN', label: 'India', currency: 'INR', checkout: true }),
  Object.freeze({ id: 'ID', label: 'Indonesia', currency: 'IDR', checkout: true }),
  Object.freeze({ id: 'TH', label: 'Thailand', currency: 'THB', checkout: true }),
  Object.freeze({ id: 'JP', label: 'Japan', currency: 'JPY', checkout: true }),
  Object.freeze({ id: 'CN', label: 'China', currency: 'CNY', checkout: true }),
  Object.freeze({ id: 'VN', label: 'Vietnam', currency: 'VND', checkout: true }),
])

export function paymentCountry(country) {
  return PAYMENT_COUNTRIES.find(item => item.id === country) || null
}

export function checkoutCountry(country) {
  return paymentCountry(country)?.checkout === true
}

export function internationalPaypalUsdPrice(packPricePhp, phpPerUsd) {
  if (!Number.isFinite(packPricePhp) || packPricePhp <= 0 ||
      !Number.isFinite(phpPerUsd) || phpPerUsd <= 0) {
    throw new Error('A valid pack price and USD/PHP exchange rate are required.')
  }
  const feeRate = 0.044
  const fixedFeeUsd = 0.30
  return Math.ceil(((packPricePhp / phpPerUsd + fixedFeeUsd) / (1 - feeRate)) * 100 - 1e-8) / 100
}
