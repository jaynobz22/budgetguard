export const ACTIVE_STORE_KEY = 'budgetguard_active_store';
export const PRICES_KEY = 'budgetguard_price_store';

// Default active store selector
export function getActiveStore() {
  return localStorage.getItem(ACTIVE_STORE_KEY) || 'Gaisano Calinan';
}

export function setActiveStore(storeName) {
  localStorage.setItem(ACTIVE_STORE_KEY, storeName);
}

// Load price records from localStorage on first import (safe parse)
let priceCache = []
try {
  const raw = localStorage.getItem(PRICES_KEY)
  if (raw) {
    priceCache = JSON.parse(raw)
  }
} catch {
  // Invalid or missing data — start with empty array
}

function syncCache() {
  localStorage.setItem(PRICES_KEY, JSON.stringify(priceCache))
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

// Save a new price record
export async function savePrice({ barcode, storeName, itemName, unitPrice }) {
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

// Initialize active store to default if not set
if (!localStorage.getItem(ACTIVE_STORE_KEY)) {
  setActiveStore('Gaisano Calinan');
}
