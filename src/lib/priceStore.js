import { clearOldDefaults } from './defaults.mjs'

export const ACTIVE_STORE_KEY = 'budgetguard_active_store';
export const PRICES_KEY = 'budgetguard_price_store';

export const STORE_CHANGED_EVENT = 'budgetguard-store-changed';

clearOldDefaults(localStorage);

// No preset store: empty until the shopper types one
export function getActiveStore() {
  return localStorage.getItem(ACTIVE_STORE_KEY) || '';
}

export function setActiveStore(storeName) {
  localStorage.setItem(ACTIVE_STORE_KEY, storeName);
  window.dispatchEvent(new Event(STORE_CHANGED_EVENT));
}

// Load price records from localStorage on first import (safe parse)
function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(PRICES_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // Invalid or missing data — start with empty array
  }
  return [];
}

let priceCache = loadFromLocalStorage();

function syncCache() {
  localStorage.setItem(PRICES_KEY, JSON.stringify(priceCache));
}

// Normalize a record coming from /api/prices into our internal shape
function normalizeRecord(r) {
  return {
    barcode: r.barcode,
    storeName: r.storeName || r.store_name,
    itemName: r.itemName || r.item_name,
    unitPrice: r.unitPrice || r.unit_price,
    updatedAt: r.updatedAt || r.updated_at
  };
}

// Sync with /api/prices when online; otherwise keep localStorage data
export async function syncWithApi() {
  try {
    if (typeof navigator === 'undefined' || !navigator.onLine) return;
    const res = await fetch('/api/prices');
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data)) {
      priceCache = data.map(normalizeRecord);
      syncCache();
    }
  } catch {
    // Offline or API error — keep existing local data
  }
}

// Kick off sync on load if online
if (typeof navigator !== 'undefined' && navigator.onLine) {
  syncWithApi();
}

// Lookup a price record by store name and barcode
export async function lookupPrice(storeName, barcode) {
  // Normalise: strip whitespace, lower case
  const normalizedStore = storeName.trim().toLowerCase();
  const normalizedBarcode = barcode.trim();
  const entry = priceCache.find(
    (p) => p.storeName.trim().toLowerCase() === normalizedStore && p.barcode === normalizedBarcode
  );
  return entry || null;
}

// Save a new price record (prefer server sync when online)
export async function savePrice({ barcode, storeName, itemName, unitPrice }) {
  // Try server sync when online
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeName, barcode, itemName, unitPrice })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          priceCache = data.map(normalizeRecord);
        } else {
          // single record response
          priceCache = [normalizeRecord(data)];
        }
        syncCache();
        return data;
      }
    } catch {
      // fall through to local save
    }
  }
  const record = {
    barcode: barcode.trim(),
    storeName: storeName.trim(),
    itemName: itemName.trim(),
    unitPrice: Number(unitPrice).toFixed(2),
    updatedAt: new Date().toISOString(),
  };
  // Avoid duplicates: remove any existing with same barcode+store, then add
  priceCache = priceCache.filter(
    (p) => !(p.barcode === barcode && p.storeName === storeName)
  );
  priceCache.push(record);
  syncCache();
}

// List all price records for a given store
export function listStorePrices(storeName) {
  const normalizedStore = storeName.trim().toLowerCase();
  return priceCache.filter(
    (p) => p.storeName.trim().toLowerCase() === normalizedStore
  );
}
