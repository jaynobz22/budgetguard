import { useEffect, useState } from 'react'
import OfflineHelp from './OfflineHelp'

const EMAIL = 'jdabblogger@gmail.com'
const UPDATED = 'December 22, 2026'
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
      <p>© {new Date().getFullYear()} BudgetGuard · Created by: <a href="https://www.jls-media.com/" target="_blank" rel="noopener noreferrer">JLS Media</a></p>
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
  ['How does the affiliate QR work?', 'Every registered account has Account > Affiliate, with a unique downloadable QR. Scanning opens new-account registration with your code. That browser remembers the last valid code for up to 30 days. An existing account cannot add or change its sponsor. Sharing is optional.'],
  ['How much affiliate commission can I earn?', 'For Pro payments, active Pro, Premium or SMART AI sponsors qualify at approval. For Premium payments, active Premium or SMART AI sponsors qualify. For SMART AI payments, only active SMART AI sponsors qualify. Each approved SMART AI payment of ₱2,990 earns ₱350 direct and ₱100 second level. Each approved Pro payment of ₱150 earns ₱10 direct and ₱5 second level. Each approved Premium payment of ₱1,500 earns ₱250 direct and ₱50 second level. Unqualified sponsors are skipped upward: the first qualified sponsor receives the first amount, and the next qualified sponsor receives the second. Only two sponsors are paid per payment. Free sponsors receive no commission and missed earnings are not held for a later upgrade. There is no payment for registration alone or a guaranteed income.'],
  ['How do I request an affiliate payout?', 'Open Account > Affiliate. With at least ₱500 available, tap Request payout, enter the amount and recipient account name, and upload your transfer QR as PNG or JPG (under 300 KB). Pending amounts are reserved. The administrator sends money manually and confirms Paid with a reference; paid amounts leave your available balance but stay in history. Rejection releases the reservation. A referral QR is not a payout QR.'],
  ['Can I estimate selling prices for a sari-sari store?', 'Yes, with Premium (₱1,500/year). In Cart turn on Sari-Sari / Reseller Mode. It is off by default. Edit Cash markup and Extra for credit; defaults are 20% and 5%, both based on original capital. ₱100 capital gives ₱120 cash or ₱125 credit, not ₱126. Each item shows a selling price per entered unit and projected profit for its quantity. The summary compares all-cash and all-credit sales, not a combined total. These are estimates before expenses, losses and unpaid credit. Rates reset when you reload.'],
  ['What is included in Free (₱0)?', 'Barcode lookup for saved branch prices, branch price memory, manual item and quantity entry with pcs / kg / lb labels, a budget guardrail and sound feedback. A barcode identifies an item; it does not contain its current shop price. If no saved price exists, enter the shelf price yourself.'],
  ['What is included in Pro (₱150/month)?', 'Pro costs ₱150 per month and includes all Free features plus Purchase History with monthly and yearly spending totals, and hands-free Voice-to-Cart with Item · Qty · Price and Item · Price · Qty modes. Voice requires a supported browser and microphone permission. Pay using the GoTyme QR from Account > Plans and submit the transaction reference. Pro starts only after the owner verifies the actual bank payment; it renews manually, not by automatic deduction.'],
  ['How does My Store work for a sari-sari store?', 'My Store is in Cart, beside Shopping, and needs Premium. After buying your stocks, tap “Add this cart to My Store stock” before Save Purchase; each item is saved with your capital, a cash price (capital +20%) and an utang price (capital +25%), which you can edit in Stock. When someone buys, open Voice, tap the mic and say “Benta dalawang sardinas”. For utang say “Utang ni Aling Nena isang mantika”; for a payment say “Bayad ni Aling Nena 50”. Check the list, then save. Each saved sale lowers your stock and adds to the day’s sales and profit. Items that are low or sold out appear under “Buy again soon” and can be sent to your shopping Cart. Voice needs internet; you can tap the items instead. A removable wrong sale restores stock if the stock item still exists; an utang entry cannot be removed if that would leave more recorded payments than debt. Review each transaction before saving. My Store needs internet and does not queue offline sales.'],
  ['Who can see my store sales and the names of people with utang?', 'Only your signed-in account. Stock, sales, utang and the names you enter for people who owe you are stored with your account so you can read them again. Enter only a name or nickname; do not enter addresses, phone numbers or ID numbers. These records are for your own bookkeeping and are not official receipts.'],
  ['What is included in Premium (₱1,500/year)?', 'Premium costs ₱1,500 per year and includes everything in Free and Pro, plus Sari-Sari / Reseller Mode: selling prices for your store at a 20% markup when sold and a further 5% when sold on credit, with editable percentages and projected profit. It also includes My Store, where you record sales and utang by voice or by tapping, and BudgetGuard keeps your stock, daily sales and profit, and each person’s utang. Premium also includes all future features and updates added during your paid year. Pay with the GoTyme QR from Account > Plans; it starts only after the owner verifies the actual payment.'],
  ['Are sales and profit the same as cash received?', 'No. Sales today includes cash sales and utang sales. The cash and utang portions are shown separately, and payments collected on earlier utang are separate from new sales. Gross profit subtracts recorded item capital only; it does not subtract rent, taxes, spoilage or other expenses, and unpaid utang is not cash received.'],
  ['Can My Store work offline?', 'Not in this version. Reading and saving My Store stock, sales, utang and payments needs internet. Offline transactions are not queued. Keep a separate record until connected; Manual Add and local shopping totals remain available in Shopping. Downloading a phone speech pack does not guarantee offline browser dictation.'],
  ['How do I correct a wrong sale or utang?', 'In My Store open the saved sale and choose Remove this entry. When permitted, the sale is removed and its quantity is restored to stock if the stock item still exists. An utang entry cannot be removed if doing so would make recorded customer payments exceed their remaining debt. Check customer payments before attempting a correction; do not delete valid payments to hide an error. Contact support if you cannot correct a record.'],
  ['Does paying an utang increase sales or stock?', 'No. Recording a payment reduces that customer’s outstanding balance. It does not create a new sale or return goods to stock. Check the customer and amount first; a payment cannot exceed their current balance.'],
  ['How do I pay for a plan?', 'Open Account > Plans and tap Get Pro, Get Premium, or Get SMART AI PLAN. A pop-up shows the payment QR. Scan it with GCash, Maya or your bank app, or tap Download QR and upload the saved image in your app’s Scan QR screen. Send the exact amount, then type the payment reference number in the pop-up and submit. The plan starts after the owner confirms the payment.'],
  ['Will the total match my receipt?', 'Not necessarily. BudgetGuard estimates quantity × entered unit price. Promotions, weighed items, checkout rounding, taxes and fees can change the final amount. Always compare with the cashier and your receipt.'],
  ['Are saved prices official or private?', 'No. Saved branch prices are reference records and may be submitted by other users. Records synced to the price service can be read through the public price lookup. Do not include personal information in item or store names.'],
  ['Can I shop without internet?', 'Open the app and sign in online before shopping. Manual Add, cart totals and budget checks run on your phone; offline reopening requires cached site files. Voice in this version needs internet, as do sign-in, payments, price syncing and saving Purchase History. Keep your cart and save when reconnected. Open Offline shopping & phone speech setup below for the separate Android download guide and its limitations.'],
  ['Can I keep a record of what I spent each month or year?', 'Yes, with Pro or Premium. After paying at the store, tap Save Purchase in Cart, check the date, store and the amount you actually paid, then Save and clear cart. Open Account > History to see the total for a month or a whole year, open each trip to see its items, delete a wrong record, or Download CSV for Excel. Only purchases you saved are counted. Records are kept in your account, so they follow you to another device. If your plan expires, History is locked but the records are kept and return when you renew. It is a personal record, not an official receipt or tax document.'],
  ['Where is my cart stored?', 'Your cart, budget and settings remain in this browser. When signed in online, cart items also sync to your private Neon account so manual and AI items can follow you to another device. Logging out does not erase all shopping data. Clearing site data can remove the local copy; avoid shared devices.'],
  ['Why does scanning fail?', 'Use the Scan tab and Scan Barcode, allow camera access and use good lighting. For the AI Camera Auto-Scanner in Cart > Shopping > Scan, hold the item and its shelf price tag steady in one frame; it needs SMART AI or an active Free Taste and internet. Check browser camera permissions. If scanning is unavailable, use Manual Add in Cart.'],
  ['How does BudgetGuard answer my voice command?', 'After each command a pop-up appears at the top of the screen and the phone beeps. “Gets Ko Boss!” with a rising beep means it was understood and saved, and shows what was added. “Paki-ulit Boss” with two low beeps means it was not clear and nothing was saved, so say the item, quantity and price again. “Nabura na Boss!” confirms an undo. In My Store it tells you when a sale, utang or payment was recorded. The answer uses an available Filipino/Tagalog voice on the phone speaker, not an English fallback. If the device has no Filipino voice, beeps and pop-ups remain and a notice appears; switch “Buddy voice on speaker” off under the Mic to keep only the pop-up and beep. Turning Sound off silences both.'],
  ['Why does voice input fail?', 'Pattern-based Voice-to-Cart needs Pro or Premium, microphone permission and browser speech recognition support. Natural AI voice needs SMART AI or an active Free Taste, microphone permission and internet; if your Free Taste ended or today’s 100 AI actions are used, the upgrade pop-up opens instead. Recognition can be inaccurate. Check every added item and price, or use Manual Add.'],
  ['Does the currency setting convert prices?', 'No exchange-rate conversion is implemented. Shopping totals use the numbers you enter, and some displays still show PHP. Use PHP for consistent results. BudgetGuard uses shelf prices × quantity and does not add VAT again.'],
  ['What is SMART AI PLAN?', 'SMART AI costs a one-time ₱2,990 for one year. There is no monthly SMART AI subscription or monthly breakdown. It includes all Premium features, hands-free AI Camera and natural Taglish, Bisaya and English AI voice, with fair use of 100 AI actions per day. Pay through Account > Plans; activation follows owner verification.'],
  ['How does the SMART AI Free Taste work?', 'Every new account starts with 3 days or 25 AI actions, whichever comes first, without payment details. The banner at the top shows time and uses remaining. It turns amber and shows a reminder when only 3 AI uses or 24 hours are left, and a notice appears once when the Free Taste ends. After it ends, AI access stops and the account returns to its base Free, Pro or Premium entitlements. Only completed scans and voice commands count.'],
  ['How do AI Camera and AI voice save records?', 'Hold one item and its shelf price tag steady; a clear result is added automatically with a beep and a 4-second duplicate cooldown. For voice, tap AI Mic, speak naturally, then pause for about one second. Isang Utos analyzes and records automatically; no second mic tap is needed. Tap Stop AI Recording only to send sooner, or in Tuloy-tuloy mode. Shopping commands add cart items; My Store commands record cash sales, utang or payments. Review the result. Unclear commands make no changes, and SMART AI needs internet.'],
  ['How do I renew or cancel Pro, Premium or SMART AI?', 'Each approved ₱150 Pro payment adds one calendar month, each approved ₱1,500 Premium payment adds one year and each approved ₱2,990 SMART AI payment adds one year. Renew manually through Account > Plans; early renewals extend the current expiry. To stop, do not pay for the next period. Premium starts when confirmed; unused Pro days are not added to it. Existing paid access lasts until its expiry, then returns to Free. No automatic deductions or in-app bank cancellation are needed.'],
  ['How do I remove or correct an item?', 'In Cart use +1, -1, ×10 or Delete. To change a name or unit price, delete the item and add it again. Clear Cart removes the current list after confirmation.'],
]

export function FAQ() {
  return (
    <>
      <p className="bg-help-intro">Plans, prices and answers before your next shopping trip.</p>
      <OfflineHelp />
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
  ['Share your affiliate QR (optional)', 'Every account has Account > Affiliate. Show or download your personal referral QR so a new user can scan it and register. The code is remembered on that browser for 30 days, or until replaced by another QR before registration. Have active Pro, Premium or SMART AI for Pro commissions, active Premium or SMART AI for Premium commissions, or active SMART AI for SMART AI commissions (₱350 direct, ₱100 second level), when the payment is approved. Unqualified sponsors are skipped upward, with two paid slots only. Without a valid referral code, new accounts are assigned to Julius Dabon (jdabblogger@gmail.com). No commission is earned while Free.'],
  ['Request and track an affiliate payout', 'With at least ₱500 available in Affiliate, request an amount and upload your bank/payment transfer QR (PNG or JPG under 300 KB), with its correct account name. Your request appears in Admin Payments > Affiliates & Payouts. The administrator opens and scans or downloads the QR, sends money manually, and marks Paid after verifying the transfer. The requested amount stays reserved until reviewed; paid payouts and references remain in your history.'],
  ['Create an account or log in', 'From the homepage choose Create Account or Login. Register with your name, email and password. All new accounts start with Free plus a SMART AI Free Taste: 3 days or 25 AI uses, whichever comes first, with no payment needed. In Account > Plans choose Pro (₱150/month), Premium (₱1,500/year) or SMART AI PLAN (one-time ₱2,990 for one year), pay using the QR in the pop-up and submit the payment reference and date. Wait for verification, then Refresh payment status.'],
  ['Meet the four tabs', 'Cart manages your shopping list and budget, and holds the Mic, the AI Camera Auto-Scanner and My Store. Scan opens barcode scanning. Prices looks up saved branch prices. Account contains your plan, purchase history, settings, guide, FAQ, legal pages and logout organized into sub-tabs.'],
  ['Set your budget before shopping', 'In Cart choose Edit Budget. Enter Default Budget and a Warning Buffer below that limit, then Collapse. For example, use a ₱1,000 budget and a ₱900 warning buffer. Watch the Running Total and Remaining Budget numbers as you add items.'],
  ['Choose the correct store / branch', 'Check Active Store in Cart, or set Store / branch in Prices. Use a specific branch name so reference prices are not confused with another store. Re-check the displayed branch before scanning.'],
  ['Add your first item manually', 'In Cart > Shopping, choose the Manual sub-tab. Enter the item name, quantity, unit label and Unit price (₱), then Add to Cart. Example: Biscuits, 2 pcs at ₱35 each gives ₱70. Manual quantity entry currently uses whole numbers with a minimum of 1; for fractional-weight purchases, enter the whole package’s actual price as 1 pcs.'],
  ['Scan a packaged product', 'Open Scan and tap Scan Barcode. Allow camera access and hold the barcode in view. If a branch price is found, verify it against the shelf price before confirming. If unknown, enter the item name, price and quantity when asked. Cancel instead of confirming an incorrect saved price, then use Manual Add.'],
  ['Check branch prices', 'Open Prices, confirm Store / branch, then type an item name or barcode in Search prices. Treat the results as references, not guaranteed current prices. Price syncing needs internet.'],
  ['Share your personal sign-up QR', 'Tap the QR icon at the top of the dashboard (beside Settings) to instantly show your personal QR to another phone. Scanning opens registration with your sponsor code. Registration alone earns no commission.'],
  ['Try Voice-to-Cart with Pro or Premium', 'In Cart select Item · Qty · Price or Item · Price · Qty, choose a supported language and tap the big round Mic. Allow microphone access. Say “biscuits two thirty five” in the first mode or “biscuits thirty five two” in the second. Keep speaking to add multiple items, using “tapos” or “next” between them. A beep tells you it started, and another beep after you speak means the item was received. Isang Utos is the default: the mic stops after one understood command; tap again for the next. Choose Tuloy-tuloy to keep listening until you tap Stop. Neither mode identifies the speaker; keep the phone close to your mouth. Say each item with both quantity and price. The app creates text, not a saved audio recording. Leaving Cart or hiding the page stops the mic. Review the recognized items and totals. Say “undo” or “bura” to remove the last item. Browser support varies.'],
  ['Listen for your buddy’s answer', 'Every voice command gets an answer. “Gets Ko Boss!” with a rising beep: the item is in your cart, at the top of the list. “Paki-ulit Boss” with two low beeps: say it again with the item, quantity and price. The answer is spoken on the speaker too, so you do not need to look at the screen. Switch “Buddy voice on speaker” off under the Mic if you prefer it quiet.'],
  ['Watch your SMART AI Free Taste', 'While your Free Taste is active, a banner at the top shows the time left and how many of your 25 AI uses remain. It turns amber with a reminder when only 3 AI uses or 24 hours are left, and tells you once when it has ended. Tap Upgrade Now any time to keep AI Camera and AI voice; otherwise your account simply continues on its Free, Pro or Premium features.'],
  ['Scan hands-free with the AI Camera (SMART AI)', 'In Cart open AI Camera Auto-Scanner and allow camera access. Hold one item and its shelf price tag steady in the same frame. When the name and price are clear, the item is added by itself with a beep and a green confirmation, then waits 4 seconds so the same item is not added twice. With My Store, choose Grocery Cart or My Store Stock first. Check the name, price and quantity it saved. It needs internet and SMART AI or an active Free Taste.'],
  ['Speak naturally with AI voice (SMART AI)', 'In Cart > Shopping > Voice, the Mic becomes AI Mic with SMART AI or an active Free Taste. Tap it, speak the way you normally talk in Taglish, Bisaya or English — for example “dalawang sardinas tig bente singko tapos isang kilong asukal otsenta” — then pause for about one second. Isang Utos analyzes and records automatically; no second mic tap is needed. Tap Stop AI Recording only to send sooner, or in Tuloy-tuloy mode. No fixed word order is needed. In My Store > Voice the same mic records cash sales, utang and utang payments. Review what was saved; unclear commands change nothing. Each completed scan or voice command counts as one AI action, up to 100 per day on the paid plan.'],
  ['Optional: estimate store selling prices (Premium)', 'With Premium, for resale purchases turn on Sari-Sari / Reseller Mode in Cart, then edit both percentages. At 20% cash markup plus 5% extra for credit, an item costing ₱100 sells at ₱120 cash or ₱125 credit. Check per-unit selling prices and Capital & projected earnings. For wholesale boxes sold by piece, enter cost per piece and number of pieces; the app does not unpack boxes automatically. Leave the switch OFF for regular groceries. Rates last for this open session only.'],
  ['Optional: run your store with My Store (Premium)', 'In Cart tap My Store. Voice opens by default and its green mic is visible even before you add stock. Open Voice to speak, or Sell to tap items manually. First fill your stock: after shopping tap “Add this cart to My Store stock”, or add items one by one in Stock. If you bought a box and sell by piece, set the number of pieces and the capital per piece in Stock. To record a sale, open Voice, choose Cash sale or Utang, tap the mic and say what was taken, for example “Benta dalawang sardinas at isang mantika” or “Utang ni Aling Nena isang mantika”, the mic stops automatically in Isang Utos. Choose Tuloy-tuloy if you prefer manual Stop. Check the list and tap Save. You can also tap the item buttons instead of speaking. The top of My Store shows today’s sales and gross profit, with cash and utang portions separate; it also shows monthly summaries. These are based on saved entries, not a physical stock count or net earnings. Stock shows what to buy again. My Store needs internet; offline entries are not queued.'],
  ['Record an utang payment (Premium)', 'In My Store open Utang, select the customer and record the amount actually received. Or open Voice and dictate “Bayad ni Aling Nena 50”, stop the mic, check the customer and amount, then Save payment. Partial payments reduce their balance; they do not create a new sale. You cannot record more than the current balance. Check the recipient before copying or sharing their statement, and send it only to that customer or an authorized recipient.'],
  ['Check stock and correct store records (Premium)', 'Check Stock regularly against the goods on your shelves. Low or sold-out items appear under Buy again soon; send them to Shopping when restocking. Restocking an existing item uses the latest entered cost and selling prices for future sales. Saved sales keep their recorded amounts. To undo a wrong sale, open it and choose Remove this entry; when permitted, its quantity returns to the existing stock item. An utang sale cannot be removed if it would leave more payments recorded than debt.'],
  ['Review and correct your cart', 'New items appear first, directly below the selected Voice, Scan or Manual tool. Total and Remaining Budget stay above the four bottom tabs while you scroll. Use +1 or -1 to adjust quantities, ×10 only when needed, and Delete to remove an item. To correct a price, delete and re-add the item. Check each subtotal and the Total before checkout.'],
  ['Pay at the store, then prepare the next trip', 'BudgetGuard does not pay the retailer. Compare your estimate with the cashier and receipt. With Pro or Premium, tap Save Purchase to record the trip in Account > History, where you can see spending per month and per year and download a CSV; saving empties the cart. Otherwise use Clear Cart and confirm to start a new list. In Account you can adjust settings or Logout; logout alone does not clear local shopping data.'],
]

export function Guide() {
  return (
    <>
      <p className="bg-help-intro">Shop with a budget, record purchases, and—with Premium—manage your store’s sales, stock and utang. With SMART AI or the Free Taste, the AI Camera and natural voice add items for you. Review each entry before saving.</p>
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
      <OfflineHelp />
      <Section title="Important before checkout">
        <p>Use PHP for consistent displays. Currency preferences do not convert prices. Shopping totals use shelf prices × quantity; BudgetGuard does not add VAT or classify item taxes. Keep your receipt and check promotions, fees and weighed goods at the cashier.</p>
      </Section>
    </>
  )
}

export function Terms() {
  return (
    <>
      <Section title="Using the service"><p>BudgetGuard, operated by Julius Dabon, provides shopping-budget tools and, with Premium, My Store for retail sales, inventory and utang bookkeeping. By using it you agree to use it lawfully, enter accurate information and protect your account. If you do not agree, stop using it.</p></Section>
      <Section title="Accounts and acceptable use"><p>Use only an account you are authorized to access. Do not attempt to access another user’s information, disrupt the service, upload malicious content or submit misleading prices or personal data to public price records.</p></Section>
      <Section title="Estimates, plans and payments"><p>Totals are estimates based on entered quantities and prices, not retailer quotations or financial advice. Free costs ₱0. Pro costs ₱150 per calendar month. Premium costs ₱1,500 per year and includes Free and Pro features, editable reseller selling prices, and My Store: sales by voice or tapping, stock tracking, low-stock reminders, daily and monthly sales and gross profit, and customer utang balances and payments. Future features and updates added during the paid year are included. Pay manually using the QR in Account; access begins only after verification. No automatic bank deductions are authorized. Early renewals extend the existing expiry; expired access returns to Free. See <HelpLink to="/refunds">Payments & Refunds</HelpLink> before paying.</p></Section>
      <Section title="My Store: sales, stock and utang"><p>My Store is a Premium bookkeeping tool, not a payment terminal, lender or debt-collection service. You are responsible for checking recognized words, customer names, quantities, capital, selling prices and payment amounts before saving. Default prices use the original capital: cash adds 20%, and utang adds 25% in total (20% plus 5 percentage points), not 5% of the cash price. You can edit selling prices. A saved cash sale or utang reduces stock; recording a customer's payment reduces their balance and does not create another sale.</p><p>Keep appropriate receipts and business records, comply with applicable retail, tax and privacy rules, and agree credit terms directly with your customers. BudgetGuard does not enforce or collect debts, issue official tax receipts or guarantee payment, stock accuracy or profit. My Store needs internet; offline sales are not queued for later saving. Keep a separate record when the service is unavailable.</p></Section>
      <Section title="Customer information and sharing"><p>Enter only the name or nickname needed to identify a customer. Do not enter IDs, addresses or other unnecessary sensitive information. You are responsible for having an appropriate basis to record customer information and for handling access or correction requests. Check the recipient before copying or sharing an utang statement; send it only to the customer concerned or someone authorized to receive it. Do not publish customer debts or use the service to harass anyone.</p></Section>
      <Section title="Availability and responsibility"><p>Features depend on browser support, permissions, network access and data accuracy. The service may change or be temporarily unavailable. Keep a separate record when needed and verify your final bill. Nothing in these terms removes rights or remedies that applicable law does not allow to be excluded.</p></Section>
      <Section title="Content and changes"><p>Do not copy BudgetGuard branding or content without permission, except as allowed by law. Updated terms will be posted here with a revised date. Material changes should be reviewed before continuing to use the service.</p></Section>
      <Section title="SMART AI features and fair use"><p>SMART AI costs a one-time ₱2,990 for one year, with no monthly option. New accounts receive a 3-day/25-action AI trial. Paid SMART AI allows 100 completed AI actions per day. AI Camera and voice may misread an image or command; review item names, shelf prices, quantities, stock, sales and utang records. Unclear results are not saved. AI access requires internet and is subject to provider availability. Trial expiry removes AI access only; it does not erase a separately active Pro or Premium plan.</p></Section>
      <Section title="Optional affiliate program"><p>Every registered account receives a referral QR and dashboard. Sharing is optional. Commissions arise only from a new referred account’s verified paid subscription, not from recruiting or registration alone. Pro payments require active Pro, Premium or SMART AI sponsors; Premium payments require active Premium or SMART AI sponsors; SMART AI payments require active SMART AI sponsors, all checked when approved: ₱10 / ₱5 for Pro (₱150 monthly), ₱250 / ₱50 for Premium (₱1,500 yearly), and ₱350 / ₱100 for SMART AI (one-time ₱2,990 yearly). The first two qualified sponsors upward receive these amounts; unqualified sponsors are skipped. No more than two sponsors are paid per payment. Missed commissions are not held for a later upgrade. New accounts without a valid sponsor code and existing sponsorless accounts are assigned to Julius Dabon (jdabblogger@gmail.com); existing sponsor connections are preserved. This applies to approved payments after this program is installed, not past approvals.</p><p>Minimum payout is ₱500. Upload your own valid transfer QR and account name. Pending amounts are reserved; after the administrator sends the transfer and marks Paid, they leave available earnings and remain in history. Rejected requests release the reservation. No automatic transfer or guaranteed review timetable is offered. Do not create fake accounts, refer yourself, submit reused or false payment references, promise income, or represent yourself as an authorized retailer employee without permission. Obtain workplace permission before displaying or promoting a QR there. Refund disputes and payout corrections require support review; the app does not automatically reverse prior commissions.</p></Section>
      <Section title="Questions or disputes"><p>Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> first to try to resolve a concern. Applicable consumer and privacy protections continue to apply; these terms do not prescribe an unconfirmed legal jurisdiction.</p></Section>
    </>
  )
}

export function Privacy() {
  return (
    <>
      <Section title="Who is responsible"><p>For privacy requests or questions, email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. BudgetGuard is operated by Julius Dabon.</p></Section>
      <Section title="Account information"><p>Registration sends your name, email, password and selected plan to BudgetGuard’s service running on Cloudflare. The service stores your name, email, plan, account timestamps and a salted password hash in Neon, along with session tokens and expiry information. Payment requests store your account identifier, transaction reference, claimed payment date, chosen plan and its amount, review status, owner review note, timestamps and subscription expiry in Neon. Only your account and the owner’s protected review page can access these records. Subscription requests do not upload bank screenshots or bank credentials; affiliate payout requests separately upload the payment QR described below; the owner checks the transfer in their banking app separately. Your browser stores a session token and cached account details to keep you signed in.</p></Section>
      <Section title="Shopping information"><p>Cart items, quantities, entered prices, budget, settings, active store and a price cache are stored in your browser’s local storage. When signed in online, cart items also sync to your private Neon account so manual and AI items can follow you across devices. When a Pro or Premium user taps Save Purchase, that purchase is sent to the service and stored in Neon with the account identifier, purchase date, store name, item names, quantities, units, prices, the app total and the amount paid. Only the signed-in account can read, export or delete these purchase records; you can delete each record in the History section of Account. Scanned price records sent to the price service contain the barcode, item name, store name, price and update time and are stored in Neon. These branch price records are publicly retrievable; never put personal information in them.</p></Section>
      <Section title="My Store and customer records"><p>When you use Premium My Store, BudgetGuard sends your stock item names, units, quantities, low-stock thresholds, capital and cash/utang prices to its service and stores them in Neon with your account identifier. Saved sales include the item, quantity, cost, selling price, total, gross profit, cash-or-utang type and date. Utang records also include the customer name or nickname you enter, their balance and recorded payments with dates and amounts. These records support your inventory, sales summaries and customer ledger; they are not part of the public branch-price lookup. The store service checks the signed-in account's ownership before returning or changing its records.</p><p>My Store does not automatically send debt reminders. If you choose Copy or Share for a customer's statement, the text goes to your clipboard or the app and recipient you select. That text contains customer and debt details; check it and the recipient before sending. Enter only necessary names or nicknames. Customers can ask the store owner to correct their records; account owners can contact us for access, correction or deletion requests. Removing browser data does not delete stored My Store records.</p></Section>
      <Section title="Affiliate referrals and payout QR"><p>We store your unique referral code and sponsor account relationship, approved-payment commissions, payout amounts, statuses, references and review notes with your account in the service. A scanned referral code is kept in browser local storage for up to 30 days and can be replaced by another scanned code before registration. Your referral QR contains only the app URL and code, not your password or bank details; anyone you show it to can use or re-share it.</p><p>Your uploaded payout QR and recipient account name are private records, returned only to your signed-in account or the payment administrator. The administrator can view and download that QR to make your requested transfer. Affiliate users see their own counts and commission history, not other users’ email addresses or bank details. The administrator sees affiliate names and emails when they have referrals. Keep the payout QR private and upload only what is needed for payment. These records have no published automatic deletion schedule; contact us for access, correction or deletion requests, which may need review of financial records.</p></Section>
      <Section title="Camera and microphone"><p>The scanner requests camera permission to read barcodes in the browser. Regular barcode scanning stays in the browser. SMART AI Camera compresses a captured item/price image to at most 512px and sends it through our server to Google Gemini for interpretation. Voice-to-Cart and My Store dictation use your browser’s speech recognition. Transcripts are used to prepare cart items, sales, utang or payments; My Store entries are saved only after you review and confirm them. Classic voice does not save an audio recording. SMART AI sends your recorded command, or its transcript, through our server to Google Gemini. The app stores the parsed result and usage count, not the original recording. Do not include passwords, PINs, OTPs or unnecessary personal information. Gemini’s provider terms also apply. Avoid speaking unnecessary personal information. Audio may be processed by your browser provider’s speech service; check its privacy documentation before using voice. You can deny camera or microphone permissions and use Manual Add instead.</p></Section>
      <Section title="Service providers and technical requests"><p>Cloudflare hosts the site and handles requests; Neon stores the account, subscription-payment, cart, AI-action, purchase-history, branch-price and My Store records described above. SMART AI image/audio interpretation uses Google Gemini through the server. See <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Cloudflare’s privacy policy</a> and <a href="https://neon.com/pdf/DPA.pdf" target="_blank" rel="noreferrer">Neon’s data processing agreement</a> for their terms. Their infrastructure may process data outside your country.</p><p>No advertising pixel or separate analytics script is included in this supplied update. Hosting-side analytics and technical-log settings have not been verified; provider settings may affect what is recorded.</p></Section>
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
      <Section title="Affiliate income is not guaranteed"><p>A QR scan or registration does not earn money by itself. Earnings depend on verified subscriptions and your active paid plan at approval. Stated commissions are gross amounts, not net profit after your subscription, expenses or any applicable obligations. Of a ₱1,500 Premium payment, ₱300 is allocated to affiliates only when both sponsors qualify; ₱1,200 remains before operating costs and taxes, not guaranteed net profit. BudgetGuard does not automatically send payouts. The administrator must verify and send each transfer. Get workplace permission before promoting QR codes at a store.</p></Section>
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
      <Section title="Current plan pricing"><p>SMART AI is a one-time ₱2,990 payment for one year, with no monthly option, and includes Premium plus AI Camera and natural AI voice. Free is ₱0. Pro is ₱150 per month for Free features plus Voice-to-Cart and Purchase History. Premium is ₱1,500 per year for everything in Pro plus Sari-Sari / Reseller Mode, My Store retail management (sales by voice or tapping, stock and low-stock reminders, daily/monthly sales and gross profit, customer utang balances and payments), and future features and updates added during the paid year. Default cash prices add 20% of capital; utang adds 25% total, with editable prices. My Store needs internet and your review before saving. Payments use the supplied GoTyme/InstaPay QR and require manual owner verification. One verified ₱150 payment grants one calendar month of Pro and one verified ₱1,500 payment grants one year of Premium, from approval or added to your current expiry. There is no automatic deduction.</p></Section>
      <Section title="Before sending money"><p>Open Account and wait for payment status to load before paying. Check the bank-displayed recipient and amount, send exactly the amount of the plan you chose (₱150, ₱1,500 or ₱2,990), then submit the successful transaction reference and date. Keep your receipt. Do not send another payment while a request is pending. A submitted request is not proof of payment. No guaranteed review or refund timetable has been published. Contact support if the recipient looks wrong or verification is delayed. To stop renewing, do not send another payment; your paid access ends at the displayed expiry.</p></Section>
      <Section title="Affiliate payouts and payment corrections"><p>Affiliate payout requests are separate from subscription payments and refunds. Minimum payout is ₱500; pending amounts are reserved, confirmed paid amounts remain in history, and rejected requests release their reservation. Contact support about wrong recipient details, disputed payments, refunds or commission corrections before resubmitting. Refund processing and commission reversals are not automatic in this version.</p></Section>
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
