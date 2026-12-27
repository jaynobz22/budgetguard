import { useEffect, useState } from 'react'

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

export function OfflineNotice() {
  const online = useOnlineStatus()
  if (online) return null
  return <aside role="status" className="bg-panel border border-edge rounded-2xl p-3 my-3 text-sm">
    <strong className="text-accent-bright">You are offline</strong>
    <p className="text-soft mt-1">Use Manual Add and check your cart total. Voice in this version needs internet. Sign-in, payments, price syncing, My Store and saving Purchase History need a connection. Keep your cart until you can save it online.</p>
  </aside>
}

// One shared, collapsed guide keeps long instructions out of the shopping controls.
export default function OfflineHelp() {
  return <details className="bg-panel border border-edge rounded-2xl p-3 my-3 text-sm">
    <summary className="text-accent-bright font-semibold cursor-pointer">Offline shopping & phone speech setup</summary>
    <div className="text-soft mt-3 space-y-3">
      <p><strong>Before leaving home:</strong> Open BudgetGuard while online and sign in. Let it finish loading. Offline reopening requires the site files to have been cached; clearing site data removes them and your local cart. Test your phone before relying on it.</p>
      <p><strong>While offline:</strong> Type the item, quantity and current price in Manual Add. Cart totals and budget checks calculate on your phone. Reseller selling-price estimates also calculate locally while your account has available credits (or unlimited/legacy access). Saved branch prices may be outdated. Save Purchase History after reconnecting; this update does not queue uploads automatically.</p>
      <p><strong>Important:</strong> The big BudgetGuard Mic currently uses browser speech recognition and needs internet. A phone keyboard’s offline speech pack is separate: downloading one does not automatically make this Mic work offline. Availability and supported languages vary by phone and browser.</p>
      <h3 className="font-semibold text-ink">Android: try downloading a phone speech pack</h3>
      <ol className="list-decimal pl-5 space-y-2">
        <li>Connect to Wi-Fi. Update Chrome, Gboard and your phone’s speech service from the Play Store if updates are offered.</li>
        <li>Open phone Settings and search for “Offline speech recognition”, “Offline speech” or “Google voice typing”. Some phones place this under Languages & input or Voice typing.</li>
        <li>If an offline-language download menu is available, open it. Choose a language offered on your phone (for example English), then tap Download and wait until it says installed. Filipino / Tagalog may not be offered. If the menu is missing, do not assume your phone supports this.</li>
        <li>Switch off Wi-Fi and mobile data. Open a text field in Notes and try the keyboard’s Mic. Check whether words appear. If it fails, use typed input or reconnect. This test checks keyboard dictation, not BudgetGuard’s big Mic.</li>
        <li>If keyboard dictation works offline, you may try it in Manual Add’s Item name field, then enter quantity and price yourself. It does not automatically add multiple items like BudgetGuard Voice-to-Cart.</li>
      </ol>
      <h3 className="font-semibold text-ink">iPhone / iPad</h3>
      <p>The Android download steps do not apply. Voice support varies by device, language and browser. Use Manual Add offline; reconnect to use the BudgetGuard Mic.</p>
      <p><strong>When signal returns:</strong> The offline notice disappears. Tap the big Mic again if you want to restart voice input, then save your purchase when online. Review every recognized item and price.</p>
      <p>Technical reference: <a className="underline text-accent-bright" href="https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API" target="_blank" rel="noreferrer">Browser speech recognition and on-device support</a>. This link needs internet.</p>
    </div>
  </details>
}
