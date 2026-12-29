import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ErrorBoundary from './ErrorBoundary'
import { LocaleProvider } from './lib/LocaleContext'

const container = document.getElementById('root')
createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <LocaleProvider>
        <App />
      </LocaleProvider>
    </ErrorBoundary>
  </StrictMode>
);

// Dark error fallback – runs only if #root is still empty after mount
(() => {
  const rootEl = document.getElementById('root')
  if (!rootEl) return
  const renderFallback = () => {
    if (rootEl.children.length === 0) {
      rootEl.innerHTML = `
        <div style="
          min-height: 100vh;
          background: #FFF8F9;
          color: #1F1D24;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: system-ui, sans-serif;
        ">
          <div style="
            background: #FFFFFF;
            border: 2px solid #E11D48;
            border-radius: 12px;
            padding: 2rem 3rem;
            max-width: 400px;
            text-align: center;
          ">
            <h2 style="margin-top:0; color:#E11D48;">Oops!</h2>
            <p style="margin-bottom:1rem;">Something went wrong while loading the app.</p>
            <button
              onClick={() => window.location.reload()}
              style="
                margin-top:1rem;
                padding:0.5rem 1rem;
                background:#E11D48;
                color:#FFF8F9;
                border:none;
                border-radius:6px;
                cursor:pointer;
                font-size:1rem;
              ">
              Reload
            </button>
          </div>
        </div>
      `
    }
  }
  window.addEventListener('error', (e) => {
    try { renderFallback() } catch (_) {}
  })
  window.addEventListener('unhandledrejection', (e) => {
    try { renderFallback() } catch (_) {}
  })
})()

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

