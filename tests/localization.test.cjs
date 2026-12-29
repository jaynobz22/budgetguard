const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

test('locale settings default safely and only restore supported languages and countries', async () => {
  const localization = await import(pathToFileURL(path.resolve('src/lib/localization.mjs')).href)
  const memory = {
    value: null,
    getItem() { return this.value },
  }
  assert.deepEqual(localization.readPreferences(memory), { locale: 'taglish', country: 'PH' })
  memory.value = JSON.stringify({ locale: 'es', country: 'JP' })
  assert.deepEqual(localization.readPreferences(memory), { locale: 'es', country: 'JP' })
  memory.value = JSON.stringify({ locale: 'hi', country: 'IN' })
  assert.deepEqual(localization.readPreferences(memory), { locale: 'hi', country: 'IN' })
  memory.value = JSON.stringify({ locale: 'ru', country: 'RU' })
  assert.deepEqual(localization.readPreferences(memory), { locale: 'taglish', country: 'PH' })
  memory.value = JSON.stringify({ locale: 'unsupported', country: 'XX' })
  assert.deepEqual(localization.readPreferences(memory), { locale: 'taglish', country: 'PH' })
})

test('country selection controls currency and disables checkout for Russia only', async () => {
  const localization = await import(pathToFileURL(path.resolve('src/lib/localization.mjs')).href)
  assert.equal(localization.countryForLocale('taglish'), 'PH')
  assert.equal(localization.countryForLocale('en'), 'US')
  assert.equal(localization.countryForLocale('en', 'PH'), 'PH')
  assert.equal(localization.countryForLocale('en', 'US'), 'US')
  assert.equal(localization.countryForLocale('unsupported'), 'US')
  assert.equal(localization.countryForLocale('es'), 'ES')
  assert.equal(localization.countryForLocale('fr'), 'FR')
  assert.equal(localization.countryForLocale('ar'), 'SA')
  for (const [locale, country, intlTag] of [
    ['hi', 'IN', 'hi-IN'],
    ['id', 'ID', 'id-ID'],
    ['th', 'TH', 'th-TH'],
    ['ja', 'JP', 'ja-JP'],
    ['zh', 'CN', 'zh-CN'],
    ['vi', 'VN', 'vi-VN'],
  ]) {
    assert.equal(localization.countryForLocale(locale), country)
    assert.equal(localization.intlLocale(locale), intlTag)
    assert.equal(localization.LOCALES.some(item => item.id === locale), true)
  }
  assert.equal(localization.currencyForCountry('PH'), 'PHP')
  assert.equal(localization.currencyForCountry('FR'), 'EUR')
  assert.equal(localization.currencySymbol('USD'), '$')
  assert.equal(localization.currencySymbol('PHP'), '₱')
  assert.equal(localization.currencySymbol('EUR'), '€')
  assert.equal(localization.currencySymbol('SAR'), 'ر.س')
  assert.equal(localization.currencySymbol('AED'), 'د.إ')
  assert.equal(localization.currencySymbol('CNY'), 'CN¥')
  assert.equal(localization.LOCALES.some(locale => locale.id === 'ru'), false)
  assert.equal(localization.COUNTRIES.some(country => country.id === 'RU'), false)
  assert.deepEqual(
    localization.COUNTRIES.map(country => country.id),
    ['PH', 'US', 'ES', 'FR', 'SA', 'AE', 'EG', 'IN', 'ID', 'TH', 'JP', 'CN', 'VN'],
  )
  assert.equal(localization.formatCurrency(1250, 'JPY', 'en'), '¥1,250')
  for (const [country, currency] of [
    ['IN', 'INR'],
    ['ID', 'IDR'],
    ['TH', 'THB'],
    ['JP', 'JPY'],
    ['CN', 'CNY'],
    ['VN', 'VND'],
  ]) {
    assert.equal(localization.currencyForCountry(country), currency)
    assert.equal(localization.countrySupportsCheckout(country), true)
  }
  assert.equal(localization.countrySupportsCheckout('RU'), false)
  assert.equal(localization.countrySupportsCheckout('US'), true)
  assert.equal(localization.countrySupportsCheckout('XX'), false)
  assert.match(localization.formatCurrency(12.5, 'EUR', 'fr'), /12,50/)
})

test('FAQ and Guide checkout guidance is translated for every supported language', async () => {
  const localization = await import(pathToFileURL(path.resolve('src/lib/localization.mjs')).href)
  const faqQuestion = 'How do I buy credits?'
  const guideIntro = 'BudgetGuard is a shopping and budget app that helps you organize a shopping list, estimate your trip total, and keep a record of what you bought. It also includes optional tools for small-store stock, cash sales, and utang bookkeeping.'
  const paymentGuidance = 'Open Account > Buy Credits, choose a pack, and use a payment method shown for your selected country. The Philippines has QR payment; other supported countries use PayPal charged in USD (with a local-currency estimate) or USDT crypto for the ₱500 and ₱1,000 packs. Checkout is unavailable when Russia is selected. QR requests need the payment reference and date, then owner verification. PayPal adds credits after successful checkout; verified crypto requests wait for owner approval.'
  for (const locale of ['taglish', 'ru', 'es', 'fr', 'ar', 'hi', 'id', 'th', 'ja', 'zh', 'vi']) {
    assert.notEqual(localization.translate(locale, faqQuestion), faqQuestion)
    assert.notEqual(localization.translate(locale, guideIntro), guideIntro)
    assert.notEqual(localization.translate(locale, paymentGuidance), paymentGuidance)
  }
})

test('voice auth privacy, billing, and confirmation prompts are localized for every supported language', async () => {
  const localization = await import(pathToFileURL(path.resolve('src/lib/localization.mjs')).href)
  const locales = ['taglish', 'en', 'es', 'fr', 'ar', 'hi', 'id', 'th', 'ja', 'zh', 'vi']
  for (const locale of locales) {
    if (locale === 'en') continue
    for (const key of [
      'Your browser’s speech service may process audio outside this app. Speak only your name/email and confirmation; never your password.',
      'Speak naturally and say which email account to log into. Gemini will understand the request; never speak your password.',
      'Browser speech may process audio externally. Your login request and any spoken email are sent as text to Google Gemini; never speak your password.',
      'Understanding your login request…',
      'Email selected. Choose the saved password for this account, then say “log me in”.',
      'Say what you want to do and the email account to log into.',
      'Tap the mic once, say your full name, then say your email when its field activates. Type your password and say “register” or “sign up”.',
      'Name added. Now say your email.',
      'Email added. Type your password, then say “register” or “sign up”.',
      'Say “log me in” to use your browser-filled login, or speak your email address.',
      'Your browser did not fill both login fields. Choose the saved password for this site or type the email and password; Gemini never receives them.',
      'During voice signup, recognized name/email text is sent to Google Gemini; your browser may process audio externally. Never speak your password.',
      'Your browser’s speech service may process audio outside this app. Speak only your email and confirmation; never your password.',
      'Voice signup uses 1 of the 25 Free Credits after successful registration; manual signup keeps all 25.',
      'Understanding your name…',
      'Understanding your email…',
      'Too many voice attempts. Wait a few minutes or type the field instead.',
      'Voice AI could not confidently understand that. Try again or type manually.',
      'Voice AI is unavailable right now. Type the field manually or try again later.',
      'Say your full name first. After you confirm it, say your email using “at” and “dot”.',
      'Listening for your full name…',
      'Name confirmed. Now say your email.',
      'Listening for your email…',
      'I heard your name. Check the Full Name field, then say “okay” or repeat your name.',
      'I heard your email. Check the Email field, then say “okay” or repeat your email.',
      'Email confirmed. Type your password, then say “register”.',
      'Review your details, type your password, then tap the mic and say “register”.',
      'Say “login” to sign in.',
    ]) {
      assert.notEqual(localization.translate(locale, key), key)
    }
  }
})
