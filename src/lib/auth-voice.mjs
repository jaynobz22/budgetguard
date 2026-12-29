export async function requestAuthVoiceParse(stage, input) {
  const body = stage === 'details'
    ? { stage, ...input }
    : { stage, transcript: String(input || '') }
  let response
  try {
    response = await fetch('/api/auth/voice-parse', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Voice AI could not connect. Try again or type the field manually.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw Object.assign(
      new Error(data.error || 'Voice AI could not understand that. Try again or type the field manually.'),
      { status: response.status },
    )
  }
  return data
}
