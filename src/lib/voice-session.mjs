export const SINGLE_COMMAND_MS = 12000
export function shouldStopVoice(mode, understood) { return mode !== 'continuous' && understood === true }
