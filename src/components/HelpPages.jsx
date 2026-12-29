import { useEffect, useState } from 'react'
import OfflineHelp from './OfflineHelp'
import { useLocale } from '../lib/LocaleContext'

const EMAIL = 'jdabblogger@gmail.com'
const UPDATED = 'December 27, 2026'
const sections = [
  ['/guide', 'Guide', 'How to use BudgetGuard'],
  ['/faq', 'FAQ', 'FAQ'],
  ['/terms', 'Terms', 'Terms & Conditions'],
  ['/privacy', 'Privacy', 'Privacy Policy'],
  ['/disclaimer', 'Disclaimer', 'Disclaimer'],
  ['/storage', 'Storage', 'Cookies & Local Storage'],
  ['/refunds', 'Refunds', 'Payments & Refunds'],
  ['/contact', 'Contact', 'Contact & Support'],
]

export function HelpLink({ to, children, className }) {
  return (
    <a
      href={to}
      className={className}
      onClick={e => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        window.history.pushState({}, '', to)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }}
    >
      {children}
    </a>
  )
}

export function useHelpPath() {
  const { t, locale } = useLocale()
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const changed = () => setPath(window.location.pathname)
    window.addEventListener('popstate', changed)
    return () => window.removeEventListener('popstate', changed)
  }, [])
  useEffect(() => {
    document.title = `${t(sections.find(([p]) => p === path)?.[2] || 'Smart shopping budget tracker')} | BudgetGuard`
    window.scrollTo(0, 0)
  }, [path, locale])
  return path
}

export function HelpFooter() {
  const { t } = useLocale()
  return (
    <footer className="bg-help-footer">
      <p>© {new Date().getFullYear()} BudgetGuard · {t('Created by')}: <a href="https://www.jls-media.com/" target="_blank" rel="noopener noreferrer">JLS Media</a></p>
    </footer>
  )
}

export function Contact() {
  return (
    <Section title="Contact & Support">
      <p>
        For support, privacy requests or billing questions, email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. BudgetGuard is operated by Julius Dabon. Never send your password, session token, database credentials or full payment card details.
      </p>
    </Section>
  )
}

function Section({ title, children }) {
  const { t } = useLocale()
  return (
    <section className="bg-help-section">
      <h2>{t(title)}</h2>
      {children}
    </section>
  )
}

const faqs = [
  ['What is BudgetGuard and how can it help me?', 'BudgetGuard is a shopping and budget app for organizing your grocery list, estimating trip totals, and keeping purchase records. Manual item entry and barcode lookup are always free. AI Voice and Camera can help add items, and credits unlock Purchase History, Spending Analytics, and My Store features. Use totals as estimates and check actual prices at checkout.'],
  ['How do I get started?', 'Create an account or log in, then open Cart to start a shopping list. New accounts receive 25 non-expiring free credits to try credit-based features. Manual Cart entry and barcode lookup stay free even when your credit balance is 0.'],
  ['What are the four main tabs?', 'Cart manages your shopping list and budget and includes AI Voice, AI Camera, and My Store. Scan opens barcode scanning. Prices looks up saved branch prices. Account contains Buy Credits, purchase history, affiliate dashboard, settings, guide, FAQ, legal pages, and logout.'],
  ['How do Pay-As-You-Go Credits work?', 'Every new account starts with 25 Free Credits (SMART AI Free Taste) with no time expiration. All features—AI Voice, AI Camera Scan, Purchase History, Spending Analytics, My Store, and Reseller Selling Prices—unlock automatically while you have credits. Manual Cart entry and barcode lookup are always FREE (0 credits), even at 0 credits!'],
  ['What Credit Packs can I buy?', 'All packs have No Expiration and Unlock All Pro & Store Features: Starter Pack ₱100 (250 credits), Sulit Shopper Pack ₱250 (750 credits: 625 base + 125 bonus), Negosyo / Store Pack ₱500 (1,650 credits: 1,250 base + 400 bonus, Most Popular), and Pakyaw / Pro Pack ₱1,000 (3,500 credits: 2,500 base + 1,000 bonus, Best Value).'],
  ['How do I buy credits?', 'Open Account > Buy Credits, choose a pack, and use a payment method shown for your selected country. The Philippines has QR payment; other supported countries use PayPal charged in USD (with a local-currency estimate) or USDT crypto for the ₱500 and ₱1,000 packs. Checkout is unavailable when Russia is selected. QR requests need the payment reference and date, then owner verification. PayPal adds credits after successful checkout; verified crypto requests wait for owner approval.'],
  ['How many credits does each action cost?', 'Manual Item Entry & Barcode Lookup: 0 credits (Always FREE). AI Voice Command (Isang Utos or each processed 15-second batch in Tuloy-tuloy): 1 credit. AI Receipt / Price Tag Scan: 2 credits. Save Purchase History: 1 credit when no AI was used in that session, or 0 credits if you already used AI Voice/Scan in that session.'],
  ['What happens when my credits reach 0?', 'Manual Cart entry and barcode lookup keep working 100% free! Your previously saved Purchase History and My Store records remain viewable in read-only mode. New AI Voice, AI Scan, and saving new History/Store records pause until you top up any Credit Pack.'],
  ['Can I keep a record of what I spent each month or year?', 'Yes! After paying at the store, tap Save Purchase in Cart (1 credit if manual, 0 credits if you used AI in that session). Open Account > History to view monthly/yearly totals, open trips, or Download CSV for Excel. Past records stay viewable even at 0 credits.'],
  ['How do I add, remove, or correct a shopping item?', 'In Cart use +1, -1, ×10 or Delete. Clear Cart removes the current list after confirmation. Manual item entry and barcode lookup are free.'],
  ['How do AI Camera and AI voice save records?', 'AI Camera reads one item and shelf price tag steady in the frame (2 credits per scan). For AI Voice (1 credit per command/batch, max 15 seconds per recording), tap AI Mic, speak naturally in Taglish, Bisaya or English, then pause ~1 second in Isang Utos or tap Stop in Tuloy-tuloy.'],
  ['How does BudgetGuard answer my voice command?', 'After each command a pop-up appears at the top of the screen and the phone beeps. “Gets Ko Boss!” means it was saved; “Paki-ulit Boss” means say it again. The spoken answer uses your browser’s native Web Speech API (window.speechSynthesis) with an available Filipino voice on your speaker.'],
  ['Can I estimate selling prices for a sari-sari store?', 'Yes! Reseller Mode unlocks automatically whenever you have available credits. In Cart turn on Sari-Sari / Reseller Mode. Edit Cash markup and Extra for credit; defaults are 20% and 5%, both based on original capital (₱100 capital gives ₱120 cash or ₱125 credit).'],
  ['How does My Store work for a sari-sari store?', 'My Store is in Cart, beside Shopping, and unlocks automatically whenever you have credits (and stays viewable read-only at 0 credits). After buying stocks, tap “Add this cart to My Store stock” before Save Purchase, or add items in Stock. When someone buys, open Voice and say “Benta dalawang sardinas”, “Utang ni Aling Nena isang mantika”, or “Bayad ni Aling Nena 50”, or tap items in Sell. My Store needs internet and does not queue offline sales.'],
  ['Who can see my store sales and the names of people with utang?', 'Only your signed-in account. Stock, sales, utang and customer names are stored with your account. Enter only a name or nickname; do not enter addresses, phone numbers or ID numbers.'],
  ['Are sales and profit the same as cash received?', 'No. Sales today includes cash sales and utang sales. Gross profit subtracts recorded item capital only; unpaid utang is not cash received.'],
  ['How does the affiliate QR work?', 'Every registered account has Account > Affiliate, with a unique downloadable QR. Scanning opens new-account registration with your code. That browser remembers the last valid code for up to 30 days. An existing account cannot add or change its sponsor. Sharing is optional.'],
  ['How much affiliate commission can I earn?', 'Qualified paid sponsors (accounts with at least one verified Credit Pack top-up or active legacy plan) earn 15% Level 1 (direct referral) and 5% Level 2 (indirect referral) on every approved Credit Pack purchase: Starter ₱100 (₱15 / ₱5), Sulit ₱250 (₱37.50 / ₱12.50), Negosyo ₱500 (₱75 / ₱25), and Pakyaw ₱1,000 (₱150 / ₱50). Unqualified free-only sponsors are skipped upward. Only two sponsors are paid per payment, and missed earnings are not held for later. There is no payment for registration alone or guaranteed income.'],
  ['How do I request an affiliate payout?', 'Open Account > Affiliate. With at least ₱500 available, tap Request payout, enter the amount and recipient account name, and upload your transfer QR as PNG or JPG (under 300 KB). Pending amounts are reserved. The administrator sends money manually and confirms Paid with a reference; paid amounts leave your available balance but stay in history. Rejection releases the reservation. A referral QR is not a payout QR.'],
]

export function FAQ() {
  const { t } = useLocale()
  return (
    <>
      <p className="bg-help-intro">{t('Learn what BudgetGuard does, how to use it, and find answers to common questions.')}</p>
      <OfflineHelp />
      <div className="bg-faq-list">
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>{t(q)}</summary>
            <p>{t(a)}</p>
          </details>
        ))}
      </div>
    </>
  )
}

const steps = [
  ['Create an account or log in', 'From the homepage choose Create Account or Login. Register with your name, email and password. All new accounts start with 25 Free Credits (no time expiration, no payment needed), unlocking AI Voice, AI Camera, Purchase History, Spending Analytics, My Store, and Reseller Mode.'],
  ['Meet the four tabs', 'Cart manages your shopping list and budget, and holds the AI Mic, the AI Camera Auto-Scanner and My Store. Scan opens barcode scanning. Prices looks up saved branch prices. Account contains Buy Credits, purchase history, affiliate dashboard, settings, guide, FAQ, legal pages and logout.'],
  ['Add items manually for free (0 credits)', 'In Cart > Shopping, choose Manual (or Scan Barcode). Enter the item name, quantity, unit label and Unit price (₱), then Add to Cart. Manual item entry is always 100% free, even when your credit balance is 0!'],
  ['Scan items with barcode or AI Camera', 'Use Scan Barcode for free barcode lookup. For AI Camera Auto-Scanner, open Cart > Shopping > Scan and hold one item and its shelf price tag steady in the same frame. When clear, it adds the item automatically with a beep and 4-second duplicate cooldown; each AI scan costs 2 credits.'],
  ['Speak naturally with AI Voice (1 credit, 15s max)', 'In Cart > Shopping > Voice (or My Store > Voice), tap AI Mic and speak naturally in Taglish, Bisaya or English — e.g. “dalawang sardinas tig bente singko tapos isang kilong asukal otsenta”. Isang Utos sends after ~1s pause; Tuloy-tuloy lets you speak a multi-item batch up to 15 seconds. One request costs 1 credit regardless of how many items are in that spoken batch.'],
  ['Save Purchase History', 'After paying at the store, tap Save Purchase in Cart to record the trip in Account > History (0 credits if you already used AI in this session, or 1 credit if manual-only). Past trips stay viewable and CSV-exportable even at 0 credits.'],
  ['Use Reseller Mode & My Store', 'While you have credits, Sari-Sari / Reseller Mode and My Store unlock automatically. Track store stock, cash & utang sales, customer balances, and daily/monthly gross profit. If your credits reach 0, past records remain viewable in read-only mode.'],
  ['Buy credits when you need more', 'New accounts can try features with 25 free credits. To top up, open Account > Buy Credits and choose a pack. Payment methods depend on your selected country: QR payment is for the Philippines; other supported countries use PayPal charged in USD with a local-currency estimate, or USDT crypto on ₱500 and ₱1,000 packs. Checkout is unavailable when Russia is selected. QR requests need owner verification, PayPal adds credits after successful checkout, and verified crypto requests need owner approval. Credits do not expire.'],
  ['Request and track an affiliate payout', 'With at least ₱500 available in Affiliate, request an amount and upload your bank/payment transfer QR (PNG or JPG under 300 KB), with its correct account name. Your request appears in Admin Payments > Affiliates & Payouts. The administrator opens and scans or downloads the QR, sends money manually, and marks Paid after verifying the transfer.'],
  ['Share your affiliate QR (optional)', 'Every account has Account > Affiliate. Show or download your personal referral QR so a new user can scan it and register. The code is remembered on that browser for 30 days, or until replaced by another QR before registration. Top up at least once (starting at ₱100) to qualify for 15% Level 1 and 5% Level 2 referral commissions on approved Credit Pack purchases. Unqualified free-only sponsors are skipped upward, with two paid slots only.'],
]

export function Guide() {
  const { t } = useLocale()
  return (
    <>
      <p className="bg-help-intro">{t('Shop with a budget, keep purchase records, and manage store sales and stock with free Manual Cart entry.')}</p>
      <Section title="What is BudgetGuard?">
        <p>{t('BudgetGuard is a shopping and budget app that helps you organize a shopping list, estimate your trip total, and keep a record of what you bought. It also includes optional tools for small-store stock, cash sales, and utang bookkeeping.')}</p>
        <p>{t('Manual item entry and barcode lookup are always free. AI Voice and AI Camera help add items faster, while available credits unlock purchase history, spending insights, reseller pricing, and My Store. Credits do not expire. These tools help keep plans and records organized; always check shelf prices and the final amount at checkout.')}</p>
      </Section>
      <OfflineHelp />
      <Section title="Before checkout">
        <p>{t('Shopping totals use entered prices × quantity; BudgetGuard does not add VAT or classify item taxes. Keep your receipt and check promotions, fees and weighed goods at the cashier.')}</p>
      </Section>
      <p className="bg-help-intro">{t('How to use BudgetGuard')}</p>
      <ol className="bg-guide-steps">
        {steps.map(([title, body], i) => (
          <li key={title}>
            <span className="bg-step-number">{i + 1}</span>
            <div>
              <h2>{t(title)}</h2>
              <p>{t(body)}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}

export function Terms() {
  return (
    <>
      <Section title="Using the service"><p>BudgetGuard, operated by Julius Dabon, provides shopping-budget tools and My Store (unlocked whenever you have available credits or unlimited/legacy access) for retail sales, inventory and utang bookkeeping. By using it you agree to use it lawfully, enter accurate information and protect your account. If you do not agree, stop using it.</p></Section>
      <Section title="Accounts and acceptable use"><p>Use only an account you are authorized to access. Do not attempt to access another user’s information, disrupt the service, upload malicious content or submit misleading prices or personal data to public price records.</p></Section>
      <Section title="Estimates, credits and payments"><p>Totals are estimates based on entered quantities and prices, not retailer quotations or financial advice. BudgetGuard operates on a Pay-As-You-Go Credit model with no recurring subscriptions and no expiration on credits. New accounts receive 25 free credits (SMART AI Free Taste) with no time expiration. Manual Cart entry and barcode lookup are always free (0 credits). AI Voice commands cost 1 credit per request/batch (15s max), AI Camera scans cost 2 credits per scan, and Save Purchase costs 1 credit when no AI was used in that session (0 credits if AI was used). Operator-designated unlimited-credit accounts keep feature access without credit deductions or top-ups. Pay manually using the QR in Account &gt; Buy Credits; credits are added after owner verification. See <HelpLink to="/refunds">Payments & Refunds</HelpLink> before paying.</p></Section>
      <Section title="My Store: sales, stock and utang"><p>My Store is a bookkeeping tool unlocked whenever you have available credits (and viewable read-only at 0 credits), not a payment terminal, lender or debt-collection service. You are responsible for checking recognized words, customer names, quantities, capital, selling prices and payment amounts before saving. Default prices use the original capital: cash adds 20%, and utang adds 25% in total (20% plus 5 percentage points), not 5% of the cash price. You can edit selling prices. A saved cash sale or utang reduces stock; recording a customer's payment reduces their balance and does not create another sale.</p><p>Keep appropriate receipts and business records, comply with applicable retail, tax and privacy rules, and agree credit terms directly with your customers. BudgetGuard does not enforce or collect debts, issue official tax receipts or guarantee payment, stock accuracy or profit. My Store needs internet; offline sales are not queued for later saving. Keep a separate record when the service is unavailable.</p></Section>
      <Section title="Customer information and sharing"><p>Enter only the name or nickname needed to identify a customer. Do not enter IDs, addresses or other unnecessary sensitive information. You are responsible for having an appropriate basis to record customer information and for handling access or correction requests. Check the recipient before copying or sharing an utang statement; send it only to the customer concerned or someone authorized to receive it. Do not publish customer debts or use the service to harass anyone.</p></Section>
      <Section title="Availability and responsibility"><p>Features depend on browser support, permissions, network access and data accuracy. The service may change or be temporarily unavailable. Keep a separate record when needed and verify your final bill. Nothing in these terms removes rights or remedies that applicable law does not allow to be excluded.</p></Section>
      <Section title="Content and changes"><p>Do not copy BudgetGuard branding or content without permission, except as allowed by law. Updated terms will be posted here with a revised date. Material changes should be reviewed before continuing to use the service.</p></Section>
      <Section title="SMART AI features and fair use"><p>New accounts receive 25 non-expiring free credits. AI Camera scans cost 2 credits per scan and AI Voice commands cost 1 credit per command/batch (up to 15 seconds per recording). Successful voice registration uses 1 of the 25 signup credits (24 remain); manual registration receives all 25. AI Camera and voice may misread an image or command; review item names, shelf prices, quantities, stock, sales and utang records. Unclear results are not saved. AI access requires internet and is subject to provider availability.</p></Section>
      <Section title="Optional affiliate program"><p>Every registered account receives a referral QR and dashboard. Sharing is optional. Commissions arise only from a referred account’s verified Credit Pack top-up, not from recruiting or registration alone. Sponsors who have completed at least one verified top-up (or hold an active legacy plan) earn 15% Level 1 (direct) and 5% Level 2 (indirect) on approved Credit Pack purchases: Starter ₱100 (₱15 / ₱5), Sulit ₱250 (₱37.50 / ₱12.50), Negosyo ₱500 (₱75 / ₱25), and Pakyaw ₱1,000 (₱150 / ₱50). The first two qualified sponsors upward receive these amounts; unqualified sponsors are skipped. No more than two sponsors are paid per payment. Missed commissions are not held for a later top-up. Only new registrations can attach a sponsor; an existing account cannot add or change its sponsor.</p><p>Minimum payout is ₱500. Upload your own valid transfer QR and account name. Pending amounts are reserved; after the administrator sends the transfer and marks Paid, they leave available earnings and remain in history. Rejected requests release the reservation. No automatic transfer or guaranteed review timetable is offered. Do not create fake accounts, refer yourself, submit reused or false payment references, promise income, or represent yourself as an authorized retailer employee without permission. Obtain workplace permission before displaying or promoting a QR there. Refund disputes and payout corrections require support review; the app does not automatically reverse prior commissions.</p></Section>
      <Section title="Questions or disputes"><p>Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> first to try to resolve a concern. Applicable consumer and privacy protections continue to apply; these terms do not prescribe an unconfirmed legal jurisdiction.</p></Section>
    </>
  )
}

export function Privacy() {
  return (
    <>
      <Section title="Who is responsible"><p>For privacy requests or questions, email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. BudgetGuard is operated by Julius Dabon.</p></Section>
      <Section title="Account information"><p>Registration sends your name, email and password to BudgetGuard’s service running on Cloudflare. The service stores your name, email, plan, credit balance, unlimited-credit flag (when granted by the operator), account timestamps and a salted password hash in Neon, along with session tokens and expiry information. Credit Pack top-up requests (and historical legacy subscription requests) store your account identifier, transaction reference, claimed payment date, chosen pack or plan, credits granted, amount, review status, owner review note, timestamps and any legacy expiry in Neon. Only your account and the owner’s protected review page can access these records. Top-up requests do not upload bank screenshots or bank credentials; affiliate payout requests separately upload the payment QR described below; the owner checks the transfer in their banking app separately. Your browser stores a session token and cached account details to keep you signed in.</p></Section>
      <Section title="Shopping information"><p>Cart items, quantities, entered prices, budget, settings, active store and a price cache are stored in your browser’s local storage. When signed in online, cart items also sync to your private Neon account so manual and AI items can follow you across devices. When an account with available credits (or one that used AI in that session, or holds unlimited/legacy access) taps Save Purchase, that purchase is sent to the service and stored in Neon with the account identifier, purchase date, store name, item names, quantities, units, prices, the app total, the amount paid and credits charged. Only the signed-in account can read, export or delete these purchase records; you can delete each record in the History section of Account, and past records remain viewable read-only even at 0 credits. Scanned price records sent to the price service contain the barcode, item name, store name, price and update time and are stored in Neon. These branch price records are publicly retrievable; never put personal information in them.</p></Section>
      <Section title="My Store and customer records"><p>When you use My Store, BudgetGuard sends your stock item names, units, quantities, low-stock thresholds, capital and cash/utang prices to its service and stores them in Neon with your account identifier. Saved sales include the item, quantity, cost, selling price, total, gross profit, cash-or-utang type and date. Utang records also include the customer name or nickname you enter, their balance and recorded payments with dates and amounts. These records support your inventory, sales summaries and customer ledger; they are not part of the public branch-price lookup. The store service checks the signed-in account's ownership before returning or changing its records, and past records stay viewable read-only even at 0 credits.</p><p>My Store does not automatically send debt reminders. If you choose Copy or Share for a customer's statement, the text goes to your clipboard or the app and recipient you select. That text contains customer and debt details; check it and the recipient before sending. Enter only necessary names or nicknames. Customers can ask the store owner to correct their records; account owners can contact us for access, correction or deletion requests. Removing browser data does not delete stored My Store records.</p></Section>
      <Section title="Affiliate referrals and payout QR"><p>We store your unique referral code and sponsor account relationship, approved-payment commissions, payout amounts, statuses, references and review notes with your account in the service. A scanned referral code is kept in browser local storage for up to 30 days and can be replaced by another scanned code before registration. Your referral QR contains only the app URL and code, not your password or bank details; anyone you show it to can use or re-share it.</p><p>Your uploaded payout QR and recipient account name are private records, returned only to your signed-in account or the payment administrator. The administrator can view and download that QR to make your requested transfer. Affiliate users see their own counts and commission history, not other users’ email addresses or bank details. The administrator sees affiliate names and emails when they have referrals. Keep the payout QR private and upload only what is needed for payment. These records have no published automatic deletion schedule; contact us for access, correction or deletion requests, which may need review of financial records.</p></Section>
      <Section title="Camera and microphone"><p>The scanner requests camera permission to read barcodes in the browser. Regular barcode scanning stays in the browser. SMART AI Camera compresses a captured item/price image to at most 512px and sends it through our server to Google Gemini for interpretation. Voice-to-Cart and My Store dictation use your browser’s speech recognition. Transcripts are used to prepare cart items, sales, utang or payments; My Store entries are saved only after you review and confirm them. Voice registration and login use browser speech recognition; the current name/email or login-request transcript is sent through our server to Google Gemini for interpretation. The password field is not included in Gemini requests. Do not speak passwords, PINs, OTPs or unnecessary personal information. Classic voice does not save an audio recording. SMART AI sends your recorded command, or its transcript, through our server to Google Gemini. The app stores the parsed result and usage count, not the original recording. Gemini’s provider terms also apply. Avoid speaking unnecessary personal information. Audio may be processed by your browser provider’s speech service; check its privacy documentation before using voice. You can deny camera or microphone permissions and use Manual Add instead.</p></Section>
      <Section title="Service providers and technical requests"><p>Cloudflare hosts the site and handles requests; Neon stores the account, credit-pack and legacy subscription payment, cart, AI-action, purchase-history, branch-price and My Store records described above. SMART AI image/audio interpretation uses Google Gemini through the server. See <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Cloudflare’s privacy policy</a> and <a href="https://neon.com/pdf/DPA.pdf" target="_blank" rel="noreferrer">Neon’s data processing agreement</a> for their terms. Their infrastructure may process data outside your country.</p><p>No advertising pixel or separate analytics script is included in this supplied update. Hosting-side analytics and technical-log settings have not been verified; provider settings may affect what is recorded.</p></Section>
      <Section title="Storage and retention"><p>Local shopping and cached account data remain until removed or overwritten in your browser. Logout removes the local session token and cached account, but does not erase all cart, price or settings data. The service rejects expired sessions; expiry does not itself establish when database rows or backups are deleted. A fixed server-data retention period has not yet been published.</p></Section>
      <Section title="Your choices and requests"><p>You can clear the cart, revoke device permissions or remove site data through browser settings. Removing site data can permanently remove your local shopping list but does not delete your server account. Email us for access, correction or deletion requests, or questions about applicable privacy rights. There is no in-app account-deletion control in this version. We may need to verify account ownership, without requesting your password.</p></Section>
      <Section title="Security and policy updates"><p>Do not use shared devices for sensitive information. No online service can promise absolute security. This notice will be updated when the app’s data practices change. It describes this version; it is not a certification of legal compliance.</p></Section>
    </>
  )
}

export function Disclaimer() {
  return (
    <>
      <Section title="Check before you pay"><p>BudgetGuard provides estimates for shopping planning, not a guaranteed checkout price. Retailer receipts and the actual checkout amount take precedence. Verify quantities, unit prices, discounts, taxes, fees, rounding and weighed goods.</p></Section>
      <Section title="Reference data and device limitations"><p>Branch prices may be outdated, incorrect or submitted by other users. Barcode scanning does not retrieve a guaranteed live retailer price. Voice recognition may mishear you. Browser support and internet availability can affect operation.</p></Section>
      <Section title="Not financial advice or a retailer"><p>BudgetGuard does not give personalized financial, tax or legal advice, sell the groceries in your cart, or process your store payment. Mentioned stores are reference names and do not imply affiliation or endorsement.</p></Section>
      <Section title="Store sales, profit and unpaid utang"><p>My Store sales totals include both cash sales and items taken on utang. They are not the same as money collected. Customer payments reduce outstanding utang and are shown separately; do not add them again as new sales. Gross profit is recorded selling revenue minus recorded item capital, before rent, transport, wages, taxes, spoilage, losses and unpaid debts. It is not net profit, guaranteed earnings, an audited financial statement or a tax return.</p><p>A ₱100 item defaults to ₱120 cash or ₱125 on utang, not ₱126. Verify prices and quantities before saving. Stock is based only on the entries you save or edit, not a physical stock count; count your goods regularly. Restocking the same item uses its latest entered capital and selling prices for future sales, while saved sales retain their recorded amounts. BudgetGuard does not automatically break a wholesale box into retail pieces. Use the correct piece count and capital per piece.</p></Section>
      <Section title="Affiliate income is not guaranteed"><p>A QR scan or registration does not earn money by itself. Earnings depend on verified Credit Pack top-ups and whether you have completed at least one verified top-up (or hold an active legacy plan) at approval. Stated commissions (15% Level 1 / 5% Level 2) are gross amounts, not net profit. BudgetGuard does not automatically send payouts. The administrator must verify and send each transfer. Get workplace permission before promoting QR codes at a store.</p></Section>
      <Section title="Your rights"><p>This notice does not exclude statutory rights or liability that cannot lawfully be excluded. For a concern, <HelpLink to="/contact">contact BudgetGuard</HelpLink>.</p></Section>
    </>
  )
}

export function Storage() {
  return (
    <>
      <Section title="What this app saves on your device"><p>The app uses local storage, not application-set cookies, for its session token, cached account, cart, budget, preferences, active store and saved price cache. Its service worker also uses browser Cache Storage for site files. These are distinct from cookies.</p></Section>
      <Section title="Hosting and optional tools"><p>The supplied app does not include advertising tags or a cookie-consent banner. Cloudflare may use technical mechanisms under its hosting services; live hosting cookie and analytics settings have not been verified. No Lovable analytics script is included in this separately hosted BudgetGuard package.</p></Section>
      <Section title="Manage or remove data"><p>Use your browser’s site settings for budgetguard.cc to clear cookies and site data, including local storage and caches. This signs you out and may erase your local cart and settings. Logging out does not clear all shopping data. Camera and microphone permissions can be revoked separately in browser site settings. Browser cleanup does not delete your Neon account.</p></Section>
      <Section title="Referral storage"><p>A scanned referral code and its 30-day expiry are kept in local storage until registration or removal of site data. Clearing site data can remove attribution before registration. Affiliate earnings and payouts require the online service; they are not an offline ledger.</p></Section>
      <Section title="My Store is not an offline ledger"><p>The cached site files and local shopping cart do not provide an offline My Store database. Stock, sales, customer utang and payment records are saved through the online service under your account. Offline transactions are not automatically queued or uploaded when the connection returns. Keep a separate record during an outage and enter it carefully when online.</p></Section>
      <Section title="More information"><p>See the <HelpLink to="/privacy">Privacy Policy</HelpLink> for information stored by the service and how to request deletion.</p></Section>
    </>
  )
}

export function Refunds() {
  return (
    <>
      <Section title="Current Credit Pack pricing"><p>BudgetGuard uses Pay-As-You-Go Credits with no subscriptions and no expiration: Starter Pack ₱100 (250 credits), Sulit Shopper Pack ₱250 (750 credits), Negosyo / Store Pack ₱500 (1,650 credits), and Pakyaw / Pro Pack ₱1,000 (3,500 credits). Having available credits unlocks all features including Save Purchase History, Spending Analytics, My Store, Reseller Selling Prices, AI Voice (1 credit per command/batch), and AI Camera Scan (2 credits per scan). Manual Cart entry and barcode lookup are always free (0 credits). Payments use the supplied GoTyme/InstaPay QR and require manual owner verification. There is no automatic deduction.</p></Section>
      <Section title="Before sending money"><p>Open Account &gt; Buy Credits and wait for payment status to load before paying. Check the bank-displayed recipient and amount, send exactly the amount of the pack you chose (₱100, ₱250, ₱500, or ₱1,000), then submit the successful transaction reference and date. Keep your receipt. Do not send another payment while a request is pending. A submitted request is not proof of payment.</p></Section>
      <Section title="Affiliate payouts and payment corrections"><p>Affiliate payout requests are separate from Credit Pack top-up payments (or legacy subscription payments) and refunds. Minimum payout is ₱500; pending amounts are reserved, confirmed paid amounts remain in history, and rejected requests release their reservation. Contact support about wrong recipient details, disputed payments, refunds or commission corrections before resubmitting. Refund processing and commission reversals are not automatic in this version.</p></Section>
      <Section title="If you have already paid"><p>Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> with your payment date, amount, reference number and a description of the issue. Do not send full card details or passwords. Refund or payment-error requests are reviewed against the transaction, terms actually offered and applicable consumer rights. This page does not remove statutory refund rights or promise a refund that has not been approved.</p></Section>
    </>
  )
}

const legalItems = [
  ['terms', 'Terms', Terms],
  ['privacy', 'Privacy', Privacy],
  ['disclaimer', 'Disclaimer', Disclaimer],
  ['storage', 'Storage', Storage],
  ['refunds', 'Refunds', Refunds],
  ['contact', 'Contact', Contact],
]

export function LegalSubTabs({ initial = 'terms' }) {
  const { t } = useLocale()
  const [sub, setSub] = useState(initial)
  const ActiveComponent = legalItems.find(([id]) => id === sub)?.[2] || Terms
  return (
    <div className="bg-help-embedded">
      <div className="bg-subtabs bg-subtabs-grid" role="tablist" aria-label="Legal and support sections">
        {legalItems.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            onClick={() => setSub(id)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <p className="bg-help-date">{t('Last updated')}: {UPDATED}</p>
      <ActiveComponent />
      <HelpFooter />
    </div>
  )
}

export function HelpSubTabs({ initial = 'guide' }) {
  const { t } = useLocale()
  const [sub, setSub] = useState(initial)
  return (
    <div className="bg-help-embedded">
      <div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Help sections">
        <button type="button" role="tab" aria-selected={sub === 'guide'} onClick={() => setSub('guide')}>
          {t('Shopping Guide')}
        </button>
        <button type="button" role="tab" aria-selected={sub === 'faq'} onClick={() => setSub('faq')}>
          FAQ
        </button>
      </div>
      <p className="bg-help-date">{t('Help updated')}: {UPDATED}</p>
      {sub === 'guide' ? <Guide /> : <FAQ />}
    </div>
  )
}

const content = { '/guide': Guide, '/faq': FAQ, '/terms': Terms, '/privacy': Privacy, '/disclaimer': Disclaimer, '/storage': Storage, '/refunds': Refunds, '/contact': Contact }

export default function HelpPages({ path }) {
  const { t } = useLocale()
  const Body = content[path]
  return (
    <div className="bg-help-shell">
      <header className="bg-help-header">
        <HelpLink to="/">← {t('Back to BudgetGuard')}</HelpLink>
        <span>{t('HELP & LEGAL')}</span>
      </header>
      <nav className="bg-subtabs bg-subtabs-grid bg-help-subtabs" aria-label="Help and legal pages">
        {sections.map(([to, shortLabel]) => (
          <HelpLink key={to} to={to} className={path === to ? 'is-active' : undefined}>
            {t(shortLabel)}
          </HelpLink>
        ))}
      </nav>
      <main id="help-content" className="bg-help-main">
        <h1>{t(sections.find(([p]) => p === path)?.[2] || 'Page not found')}</h1>
        <p className="bg-help-date">{t(['/faq', '/guide', '/contact'].includes(path) ? 'Help updated' : 'Last updated')}: {UPDATED}</p>
        {Body ? <Body /> : <p>{t('This page does not exist.')} <HelpLink to="/">{t('Return to BudgetGuard')}</HelpLink>.</p>}
      </main>
      <HelpFooter />
    </div>
  )
}
