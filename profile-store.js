// Explicit imports let every tool and backup use the same immutable document profile.
// Node-only core tests pass their own storage, as before.
export const localStorage = typeof window === 'undefined' ? undefined : window.odinProfile.storage;
export const liveStorage = typeof window === 'undefined' ? undefined : window.odinProfile.liveStorage ?? localStorage;
