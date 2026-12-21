import { useEffect, useState } from 'react'

const EMAIL = 'jdabblogger@gmail.com'
const UPDATED = 'December 21, 2026'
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
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const changed = () => setPath(window.location.pathname)
    window.addEventListener('popstate', changed)
    return () => window.removeEventListener('popstate', changed)
  }, [])
  useEffect(() => {
    document.title = `${sections.find(([p]) => p === path)?.[2] || 'Smart shopping budget tracker'} | BudgetGuard`
    window.scrollTo(0, 0)
  }, [path])
  return path
}

export function HelpFooter() {
  return (
    <footer className="bg-help-footer">
      <p>© {new Date().getFullYear()} BudgetGuard · Julius Dabon</p>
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
  return (
    <section className="bg-help-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

const faqs = [
  ['Can I estimate selling prices for a sari-sari store?', 'Yes, with Premium (₱1,500/year). In Cart turn on Sari-Sari / Reseller Mode. It is off by default. Edit Cash markup and Extra for credit; defaults are 20% and 5%, both based on original capital. ₱100 capital gives ₱120 cash or ₱125 credit, not ₱126. Each item shows a selling price per entered unit and projected profit for its quantity. The summary compares all-cash and all-credit sales, not a combined total. These are estimates before expenses, losses and unpaid credit. Rates reset when you reload.'],
  ['What is included in Free (₱0)?', 'Barcode lookup for saved branch prices, branch price memory, manual item and quantity entry with pcs / kg / lb labels, a budget guardrail and sound feedback. A barcode identifies an item; it does not contain its current shop price. If no saved price exists, enter the shelf price yourself.'],
  ['What is included in Pro (₱150/month)?', 'Pro costs ₱150 per month and includes all Free features plus Purchase History with monthly and yearly spending totals, and hands-free Voice-to-Cart with Item · Qty · Price and Item · Price · Qty modes. Voice requires a supported browser and microphone permission. Pay using the GoTyme QR from Account > Plans and submit the transaction reference. Pro starts only after the owner verifies the actual bank payment; it renews manually, not by automatic deduction.'],
  ['What is included in Premium (₱1,500/year)?', 'Premium costs ₱1,500 per year and includes everything in Free and Pro, plus Sari-Sari / Reseller Mode: selling prices for your store at a 20% markup when sold and a further 5% when sold on credit, with editable percentages and projected profit. Premium also includes all future features and updates added during your paid year. Pay with the GoTyme QR from Account > Plans; it starts only after the owner verifies the actual payment.'],
  ['How do I pay for a plan?', 'Open Account > Plans and tap Get Pro or Get Premium. A pop-up shows the payment QR. Scan it with GCash, Maya or your bank app, or tap Download QR and upload the saved image in your app’s Scan QR screen. Send the exact amount, then type the payment reference number in the pop-up and submit. The plan starts after the owner confirms the payment.'],
  ['Will the total match my receipt?', 'Not necessarily. BudgetGuard estimates quantity × entered unit price. Promotions, weighed items, checkout rounding, taxes and fees can change the final amount. Always compare with the cashier and your receipt.'],
  ['Are saved prices official or private?', 'No. Saved branch prices are reference records and may be submitted by other users. Records synced to the price service can be read through the public price lookup. Do not include personal information in item or store names.'],
  ['Can I shop without internet?', 'Some previously saved information may remain available in your browser, but offline operation is not guaranteed. Account sign-in and price syncing require internet. Do not rely on this as your only shopping record.'],
  ['Can I keep a record of what I spent each month or year?', 'Yes, with Pro or Premium. After paying at the store, tap Save Purchase in Cart, check the date, store and the amount you actually paid, then Save and clear cart. Open Account > History to see the total for a month or a whole year, open each trip to see its items, delete a wrong record, or Download CSV for Excel. Only purchases you saved are counted. Records are kept in your account, so they follow you to another device. If your plan expires, History is locked but the records are kept and return when you renew. It is a personal record, not an official receipt or tax document.'],
  ['Where is my cart stored?', 'Your cart, budget and settings are saved in this browser, not as a cross-device account backup. Logging out does not erase all shopping data. Clearing site data can remove it; avoid shared devices.'],
  ['Why does scanning fail?', 'Use the Scan tab and Scan Barcode, allow camera access and use good lighting. Check browser camera permissions. If scanning is unavailable, use Manual Add in Cart.'],
  ['Why does voice input fail?', 'Voice-to-Cart needs Pro or Premium, microphone permission and browser speech recognition support. Recognition can be inaccurate. Check every added item and price, or use Manual Add.'],
  ['Does the currency setting convert prices?', 'No exchange-rate conversion is implemented. Shopping totals use the numbers you enter, and some displays still show PHP. Use PHP for consistent results. Tax settings are not reliably applied to every total; check taxes on the receipt.'],
  ['How do I renew or cancel Pro or Premium?', 'Each approved ₱150 Pro payment adds one calendar month and each approved ₱1,500 Premium payment adds one year. Renew manually through Account > Plans; early renewals extend the current expiry. To stop, do not pay for the next period. Premium starts when confirmed; unused Pro days are not added to it. Existing paid access lasts until its expiry, then returns to Free. No automatic deductions or in-app bank cancellation are needed.'],
  ['How do I remove or correct an item?', 'In Cart use +1, -1, ×10 or Delete. To change a name or unit price, delete the item and add it again. Clear Cart removes the current list after confirmation.'],
]

export function FAQ() {
  return (
    <>
      <p className="bg-help-intro">Plans, prices and answers before your next shopping trip.</p>
      <div className="bg-faq-list">
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </>
  )
}

const steps = [
  ['Create an account or log in', 'From the homepage choose Create Account or Login. Register with your name, email and password. All new accounts start with Free. In Account > Plans choose Pro (₱150/month) or Premium (₱1,500/year), pay using the QR in the pop-up and submit the payment reference and date. Wait for verification, then Refresh payment status.'],
  ['Meet the four tabs', 'Cart manages your shopping list and budget. Scan opens barcode scanning. Prices looks up saved branch prices. Account contains your plan, purchase history, settings, guide, FAQ, legal pages and logout organized into sub-tabs.'],
  ['Set your budget before shopping', 'In Cart choose Edit Budget. Enter Default Budget and a Warning Buffer below that limit, then Collapse. For example, use a ₱1,000 budget and a ₱900 warning buffer. Watch the Running Total and Remaining Budget numbers as you add items.'],
  ['Choose the correct store / branch', 'Check Active Store in Cart, or set Store / branch in Prices. Use a specific branch name so reference prices are not confused with another store. Re-check the displayed branch before scanning.'],
  ['Add your first item manually', 'In Cart, find Manual Add. Enter the item name, quantity, unit label and Unit price (₱), then Add to Cart. Example: Biscuits, 2 pcs at ₱35 each gives ₱70. Manual quantity entry currently uses whole numbers with a minimum of 1; for fractional-weight purchases, enter the whole package’s actual price as 1 pcs.'],
  ['Scan a packaged product', 'Open Scan and tap Scan Barcode. Allow camera access and hold the barcode in view. If a branch price is found, verify it against the shelf price before confirming. If unknown, enter the item name, price and quantity when asked. Cancel instead of confirming an incorrect saved price, then use Manual Add.'],
  ['Check branch prices', 'Open Prices, confirm Store / branch, then type an item name or barcode in Search prices. Treat the results as references, not guaranteed current prices. Price syncing needs internet.'],
  ['Try Voice-to-Cart with Pro or Premium', 'In Cart select Item · Qty · Price or Item · Price · Qty, choose a supported language and tap the big round Mic. Allow microphone access. Say “biscuits two thirty five” in the first mode or “biscuits thirty five two” in the second. Keep speaking to add multiple items, using “tapos” or “next” between them. A beep tells you it started, and another beep after you speak means the item was received. Tap the big Mic again when finished; pauses do not turn it off. Say each item with both quantity and price. The app creates text, not a saved audio recording. Leaving Cart or hiding the page stops the mic. Review the recognized items and totals. Say “undo” or “bura” to remove the last item. Browser support varies.'],
  ['Optional: estimate store selling prices (Premium)', 'With Premium, for resale purchases turn on Sari-Sari / Reseller Mode in Cart, then edit both percentages. At 20% cash markup plus 5% extra for credit, an item costing ₱100 sells at ₱120 cash or ₱125 credit. Check per-unit selling prices and Capital & projected earnings. For wholesale boxes sold by piece, enter cost per piece and number of pieces; the app does not unpack boxes automatically. Leave the switch OFF for regular groceries. Rates last for this open session only.'],
  ['Review and correct your cart', 'Use +1 or -1 to adjust quantities, ×10 only when needed, and Delete to remove an item. To correct a price, delete and re-add the item. Check each subtotal and the Total before checkout.'],
  ['Pay at the store, then prepare the next trip', 'BudgetGuard does not pay the retailer. Compare your estimate with the cashier and receipt. With Pro or Premium, tap Save Purchase to record the trip in Account > History, where you can see spending per month and per year and download a CSV; saving empties the cart. Otherwise use Clear Cart and confirm to start a new list. In Account you can adjust settings or Logout; logout alone does not clear local shopping data.'],
]

export function Guide() {
  return (
    <>
      <p className="bg-help-intro">A simple shopping routine: set a budget, add items, check the total, then pay at the store.</p>
      <ol className="bg-guide-steps">
        {steps.map(([title, body], i) => (
          <li key={title}>
            <span className="bg-step-number">{i + 1}</span>
            <div>
              <h2>{title}</h2>
              <p>{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <Section title="Important before checkout">
        <p>Use PHP for consistent displays. Currency preferences do not convert prices, and tax preferences are not consistently included in totals. Keep your receipt and check promotions, fees and weighed goods at the cashier.</p>
      </Section>
    </>
  )
}

export function Terms() {
  return (
    <>
      <Section title="Using the service"><p>BudgetGuard, operated by Julius Dabon, is a shopping-budget reference tool. By using it you agree to use it lawfully, enter accurate information and protect your account. If you do not agree, stop using it.</p></Section>
      <Section title="Accounts and acceptable use"><p>Use only an account you are authorized to access. Do not attempt to access another user’s information, disrupt the service, upload malicious content or submit misleading prices or personal data to public price records.</p></Section>
      <Section title="Estimates, plans and payments"><p>Totals are estimates based on entered quantities and prices, not retailer quotations or financial advice. Free costs ₱0. Pro costs ₱150 per calendar month. Premium costs ₱1,500 per year and includes the features offered in the app during that paid year. Pay manually using the QR in Account; access begins only after verification. No automatic bank deductions are authorized. Early renewals extend the existing expiry; expired access returns to Free. See <HelpLink to="/refunds">Payments & Refunds</HelpLink> before paying.</p></Section>
      <Section title="Availability and responsibility"><p>Features depend on browser support, permissions, network access and data accuracy. The service may change or be temporarily unavailable. Keep a separate record when needed and verify your final bill. Nothing in these terms removes rights or remedies that applicable law does not allow to be excluded.</p></Section>
      <Section title="Content and changes"><p>Do not copy BudgetGuard branding or content without permission, except as allowed by law. Updated terms will be posted here with a revised date. Material changes should be reviewed before continuing to use the service.</p></Section>
      <Section title="Questions or disputes"><p>Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> first to try to resolve a concern. Applicable consumer and privacy protections continue to apply; these terms do not prescribe an unconfirmed legal jurisdiction.</p></Section>
    </>
  )
}

export function Privacy() {
  return (
    <>
      <Section title="Who is responsible"><p>For privacy requests or questions, email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. BudgetGuard is operated by Julius Dabon.</p></Section>
      <Section title="Account information"><p>Registration sends your name, email, password and selected plan to BudgetGuard’s service running on Cloudflare. The service stores your name, email, plan, account timestamps and a salted password hash in Neon, along with session tokens and expiry information. Payment requests store your account identifier, transaction reference, claimed payment date, chosen plan and its amount, review status, owner review note, timestamps and subscription expiry in Neon. Only your account and the owner’s protected review page can access these records. The app does not upload bank screenshots or bank credentials; the owner checks the transfer in their banking app separately. Your browser stores a session token and cached account details to keep you signed in.</p></Section>
      <Section title="Shopping information"><p>Cart items, quantities, entered prices, budget, settings, active store and a price cache are stored in your browser’s local storage. They are not a cross-device cart backup. When a Pro or Premium user taps Save Purchase, that purchase is sent to the service and stored in Neon with the account identifier, purchase date, store name, item names, quantities, units, prices, the app total and the amount paid. Only the signed-in account can read, export or delete these purchase records; you can delete each record in the History section of Account. Scanned price records sent to the price service contain the barcode, item name, store name, price and update time and are stored in Neon. These branch price records are publicly retrievable; never put personal information in them.</p></Section>
      <Section title="Camera and microphone"><p>The scanner requests camera permission to read barcodes in the browser. The reviewed app does not upload camera photos or video. Voice-to-Cart uses your browser’s speech recognition and the transcript to add items. Audio may be processed by your browser provider’s speech service; check its privacy documentation before using voice. You can deny camera or microphone permissions and use Manual Add instead.</p></Section>
      <Section title="Service providers and technical requests"><p>Cloudflare hosts the site and handles requests; Neon stores the account, payment, purchase-history and branch-price records described above. See <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Cloudflare’s privacy policy</a> and <a href="https://neon.com/pdf/DPA.pdf" target="_blank" rel="noreferrer">Neon’s data processing agreement</a> for their terms. Their infrastructure may process data outside your country.</p><p>No advertising pixel or separate analytics script is included in this supplied update. Hosting-side analytics and technical-log settings have not been verified; provider settings may affect what is recorded.</p></Section>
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
      <Section title="More information"><p>See the <HelpLink to="/privacy">Privacy Policy</HelpLink> for information stored by the service and how to request deletion.</p></Section>
    </>
  )
}

export function Refunds() {
  return (
    <>
      <Section title="Current plan pricing"><p>Free is ₱0. Pro is ₱150 per month for Free features plus Voice-to-Cart and Purchase History. Premium is ₱1,500 per year for everything in Pro plus Sari-Sari / Reseller Mode and future features. Payments use the supplied GoTyme/InstaPay QR and require manual owner verification. One verified ₱150 payment grants one calendar month of Pro and one verified ₱1,500 payment grants one year of Premium, from approval or added to your current expiry. There is no automatic deduction.</p></Section>
      <Section title="Before sending money"><p>Open Account and wait for payment status to load before paying. Check the bank-displayed recipient and amount, send exactly the amount of the plan you chose (₱150 or ₱1,500), then submit the successful transaction reference and date. Keep your receipt. Do not send another payment while a request is pending. A submitted request is not proof of payment. No guaranteed review or refund timetable has been published. Contact support if the recipient looks wrong or verification is delayed. To stop renewing, do not send another payment; your paid access ends at the displayed expiry.</p></Section>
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
            {label}
          </button>
        ))}
      </div>
      <p className="bg-help-date">Last updated: {UPDATED}</p>
      <ActiveComponent />
      <HelpFooter />
    </div>
  )
}

export function HelpSubTabs({ initial = 'guide' }) {
  const [sub, setSub] = useState(initial)
  return (
    <div className="bg-help-embedded">
      <div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Help sections">
        <button type="button" role="tab" aria-selected={sub === 'guide'} onClick={() => setSub('guide')}>
          Shopping Guide
        </button>
        <button type="button" role="tab" aria-selected={sub === 'faq'} onClick={() => setSub('faq')}>
          FAQ
        </button>
      </div>
      <p className="bg-help-date">Help updated: {UPDATED}</p>
      {sub === 'guide' ? <Guide /> : <FAQ />}
    </div>
  )
}

const content = { '/guide': Guide, '/faq': FAQ, '/terms': Terms, '/privacy': Privacy, '/disclaimer': Disclaimer, '/storage': Storage, '/refunds': Refunds, '/contact': Contact }

export default function HelpPages({ path }) {
  const Body = content[path]
  return (
    <div className="bg-help-shell">
      <header className="bg-help-header">
        <HelpLink to="/">← Back to BudgetGuard</HelpLink>
        <span>HELP &amp; LEGAL</span>
      </header>
      <nav className="bg-subtabs bg-subtabs-grid bg-help-subtabs" aria-label="Help and legal pages">
        {sections.map(([to, shortLabel]) => (
          <HelpLink key={to} to={to} className={path === to ? 'is-active' : undefined}>
            {shortLabel}
          </HelpLink>
        ))}
      </nav>
      <main id="help-content" className="bg-help-main">
        <h1>{sections.find(([p]) => p === path)?.[2] || 'Page not found'}</h1>
        <p className="bg-help-date">{['/faq', '/guide', '/contact'].includes(path) ? 'Help updated' : 'Last updated'}: {UPDATED}</p>
        {Body ? <Body /> : <p>This page does not exist. <HelpLink to="/">Return to BudgetGuard</HelpLink>.</p>}
      </main>
      <HelpFooter />
    </div>
  )
}
