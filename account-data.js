// Stored values, not the portable backup format: preserve IDs and internal fields.
// Transient alerts, credentials and documents are intentionally absent.
export const ACCOUNT_STORAGE_KEYS = Object.freeze([
  'odin-alarms-v1', 'odin-countdowns-v1', 'odin-calendar-v1',
  'odin-shared-expenses-v1', 'odin-calculator-v1', 'odin-calculator-floating-size',
  'odin-catalog-preferences-v1', 'odin:u01:sony-clock:v1', 'odin-appearance-v1',
  'odin-time-control-v1', 'odin-timer-v1', 'odin-focus-v1',
  'odin-date-calculator-v1', 'odin-converter-v1', 'odin-qr-preferences-v1',
  'odin-codec-preferences-v1', 'odin-password-settings-v2',
  'odin-text-workshop-preferences-v1',
]);

export const SYNC_VERSION = 1;
export const MAX_VALUE_BYTES = 800_000;
export const MAX_BATCH_BYTES = 900_000;
const keys = new Set(ACCOUNT_STORAGE_KEYS);
const bytes = value => new TextEncoder().encode(value).length;

export function validStoredValue(key, value) {
  if (!keys.has(key)) return false;
  if (value === null) return true;
  if (typeof value !== 'string' || bytes(value) > MAX_VALUE_BYTES) return false;
  if (key === 'odin-calculator-floating-size') return ['normal', 'compact', 'mini'].includes(value);
  try {
    const parsed = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch { return false; }
}

export function captureAccountData(storage) {
  return Object.fromEntries(ACCOUNT_STORAGE_KEYS.map(key => {
    const value = storage.getItem(key);
    if (!validStoredValue(key, value)) throw new Error(`Dato no sincronizable: ${key}`);
    return [key, value];
  }));
}

export function validSyncRequest(input) {
  if (!input || input.version !== SYNC_VERSION || !Number.isSafeInteger(input.cursor) || input.cursor < 0 ||
      !Array.isArray(input.changes) || input.changes.length > ACCOUNT_STORAGE_KEYS.length) return false;
  const seen = new Set();
  return bytes(JSON.stringify(input)) <= MAX_BATCH_BYTES && input.changes.every(change => {
    if (!change || seen.has(change.id) || !Number.isSafeInteger(change.baseRevision) || change.baseRevision < 0 ||
        !validStoredValue(change.id, change.value)) return false;
    seen.add(change.id);
    return true;
  });
}
