export async function smartAiApi(path, body) {
  const token = localStorage.getItem('budgetGuard_token') || ''
  let response
  try {
    response = await fetch(path, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  } catch {
    throw new Error('No connection. Nothing new was saved; check your cart or store before trying again.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || data.message || 'SMART AI could not complete the request.')
    error.status = response.status; error.upgrade = data.upgrade
    throw error
  }
  return data
}

export function blobBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the captured media.'))
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.readAsDataURL(blob)
  })
}
