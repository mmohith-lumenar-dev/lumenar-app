import type { mock } from '../mock/server'

/** The mock server's extra switches. Null with a real backend, and then nothing that uses them is shown. */
export let demo: typeof mock | null = null
export const setDemo = (d: typeof mock) => { demo = d }
