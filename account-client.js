import {ACCOUNT_STORAGE_KEYS, validStoredValue} from './account-data.js';

const messages = {
  401: 'Usuario o contraseña incorrectos, o sesión caducada. Vuelve a iniciar sesión.',
  409: 'La cuenta ha cambiado. Recarga ODÍN antes de continuar.',
  429: 'Se han realizado demasiados intentos. Espera 15 minutos antes de volver a probar.',
  507: 'La cuenta ha alcanzado el espacio de sincronización disponible en la Raspberry.',
};
export async function accountRequest(path, {data, user, fetcher = fetch} = {}) {
  if (!['session', 'login', 'logout', 'sync','mfa/configure','mfa/finish','mfa/cancel','mfa/status','mfa/rotate','mfa/revoke-others'].includes(path)) throw new Error('Operación de cuenta no admitida.');
  if (path === 'sync' && !user?.id) throw new Error('Inicia sesión antes de sincronizar.');
  const headers = {Accept: 'application/json'};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (user) headers['X-ODIN-Account'] = user.id;
  let response;
  try {
    response = await fetcher('/api/odin/' + path, {
      method: data === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers,
      body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(12_000),
    });
  } catch { throw Object.assign(new Error('No hay conexión con Izar. Tus datos siguen guardados en este dispositivo.'), {status: 0}); }
  if (!response.ok) {let detail={};try{detail=await response.json()}catch{}throw Object.assign(new Error(messages[response.status] || 'Izar no está disponible. Puedes seguir utilizando tus datos en este dispositivo.'), {status: response.status,code:detail.error});}
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Izar ha devuelto una respuesta no válida.');
  return response.json();
}

const pendingFlushes = new WeakMap();
export function flushPendingLogout(profile, fetcher = fetch) {
  if (pendingFlushes.has(profile)) return pendingFlushes.get(profile);
  const task = flushLogout(profile, fetcher).finally(() => pendingFlushes.delete(profile));
  pendingFlushes.set(profile, task);
  return task;
}
async function flushLogout(profile, fetcher) {
  const user = profile.pendingLogout();
  if (!user) return;
  try { await accountRequest('logout', {data: {}, user, fetcher}); }
  catch (error) {
    // No valid cookie or a different cookie means this browser no longer owns that session.
    if (![401, 409].includes(error.status)) throw error;
  }
  profile.clearLogout(user.id);
}

export function guestImportPlan(profile) {
  if (!profile.user) throw new Error('Inicia sesión antes de incorporar datos locales.');
  return ACCOUNT_STORAGE_KEYS.map(key => {
    const source = profile.guestValue(key), target = profile.storage.getItem(key);
    return {key, value: source, state: source === null ? 'absent' : !validStoredValue(key, source) ? 'invalid' :
      target === source ? 'same' : target === null ? 'available' : 'occupied'};
  });
}

export function copyGuestData(profile, plan) {
  // Recheck all values at click time; never replace a concurrent edit or execute imported content.
  const current = guestImportPlan(profile);
  const selected = plan.filter(row => row.state === 'available');
  for (const row of selected) {
    const latest = current.find(item => item.key === row.key);
    if (!latest || latest.state !== 'available' || latest.value !== row.value) throw new Error('Los datos han cambiado. Revisa de nuevo la selección.');
  }
  const written = [];
  try {
    for (const row of selected) { profile.storage.setItem(row.key, row.value); written.push(row.key); }
  } catch {
    // Best-effort rollback leaves the source untouched, including on storage quota exhaustion.
    for (const key of written.reverse()) { try { profile.storage.removeItem(key); } catch {} }
    throw new Error('No se pudo completar la copia. Los datos del modo local se conservan.');
  }
  return written.length;
}
