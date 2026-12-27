export const MAX_VOICE_COMMAND_MS = 15000
export const SINGLE_COMMAND_MS = MAX_VOICE_COMMAND_MS
export function shouldStopVoice(mode, understood) { return mode !== 'continuous' && understood === true }

