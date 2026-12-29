/** True in `npm run dev` without a backend, and in the one-file demo. The mock server is left out of every other build. */
declare const __MOCK__: boolean
/** True when a developer points the platform pages at a real gateway. */
declare const __GATEWAY__: boolean
/** True in `npm run dev` with a backend. Its `mock` sign-in is offered only then, never in a build. */
declare const __DEV_SERVER__: boolean
/** True only in the one-file demo: it also shows what the first version does without (`x-release: later` in the contract). */
declare const __LATER__: boolean
