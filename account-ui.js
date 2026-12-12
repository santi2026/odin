import {accountRequest, flushPendingLogout, guestImportPlan, copyGuestData} from './account-client.js?v=2';
import {ACCOUNT_STORAGE_KEYS} from './account-data.js';
import {startSyncUI} from './account-sync-ui.js?v=3';
import {SECTIONS, buildBackup} from './preview-admin/admin-core.js?v=appearance-1&profiles=2';

const profile = window.odinProfile;
const unavailable = profile.id === 'unavailable';
const user = profile.user;
const accountUrl = '/preview-admin/#sincronizacion';
const label = key => SECTIONS.find(section => section.key === key || section.sizeKey === key)?.label ?? key;
const sync = user ? startSyncUI(profile, key => ({
  'odin-calendar-v1': 'Calendario, vacaciones y festivos',
  'odin-calculator-floating-size': 'Tamaño de la calculadora flotante',
}[key] ?? label(key)), preventiveBackups) : null;
let panel, busy = false, verified = false, sessionMessage = '', plan = [];
const disabledBefore = new WeakMap();

function preventiveBackups() {
  const stores = [['local', {getItem: key => profile.guestValue(key)}], ['cuenta', profile.storage]];
  return stores.filter(([, storage]) => ACCOUNT_STORAGE_KEYS.some(key => storage.getItem(key) !== null))
    .map(([scope, storage]) => ({scope, value: buildBackup(storage)}));
}
function feedback(message, error = false) {
  const node = panel.querySelector('[data-account-feedback]');
  node.textContent = message; node.classList.toggle('is-error', error);
}
function setBusy(next) {
  busy = next;
  panel.setAttribute('aria-busy', String(next));
  for (const control of panel.querySelectorAll('button,input')) {
    if (next) { disabledBefore.set(control, control.disabled); control.disabled = true; }
    else control.disabled = disabledBefore.get(control) ?? false;
  }
}
async function checkSession() {
  if (unavailable || busy) return;
  try {
    await flushPendingLogout(profile);
    if (!user) { if (panel) renderSession(); return; }
    const result = await accountRequest('session');
    if (result.user?.id?.toLowerCase() !== user.id) throw Object.assign(new Error('La sesión de Izar pertenece a otra cuenta. Inicia sesión de nuevo para conectar este perfil.'), {status: 409});
    verified = true;
    sessionMessage = 'Sesión verificada con Izar.';
    if (result.user.username !== user.username) {
      profile.select(result.user); window.odinProfileNavigation.reload(); return;
    }
  } catch (error) { verified = false; sessionMessage = error.message; }
  if (panel) renderSession();
}
function renderSession() {
  panel.querySelector('[data-account-session]').textContent = user ? sessionMessage || 'Comprobando la sesión de Izar…' :
    profile.pendingLogout?.() ? 'El cierre de sesión en Izar está pendiente de conexión.' : 'Modo local';
  panel.querySelector('[data-account-login]').hidden = Boolean(user && (verified || !sessionMessage));
  panel.querySelector('[data-account-login-title]').textContent = user ? 'Volver a iniciar sesión' : 'Iniciar sesión';
}
function renderImport() {
  const list = panel.querySelector('[data-account-import-list]');
  list.replaceChildren();
  try { plan = guestImportPlan(profile).filter(row => row.state !== 'absent'); }
  catch (error) { feedback(error.message, true); return; }
  for (const row of plan) {
    const item = document.createElement('label'), text = document.createElement('span'), small = document.createElement('small');
    const input = document.createElement('input'); input.type = 'checkbox'; input.dataset.key = row.key;
    input.disabled = row.state !== 'available'; input.checked = row.state === 'available';
    text.textContent = label(row.key);
    small.textContent = ({available: 'Se copiará a esta cuenta', same: 'Ya está en esta cuenta',
      occupied: 'La cuenta ya tiene datos; se conservan', invalid: 'Formato local no compatible; se conserva el original'})[row.state];
    text.append(small); item.append(input, text); list.append(item);
  }
  if (!plan.length) list.textContent = 'El modo local no tiene datos guardados para incorporar.';
  const button = panel.querySelector('[data-account-copy]');
  const update = () => {
    const count = list.querySelectorAll('input:checked:not(:disabled)').length;
    button.disabled = count === 0;
    button.textContent = `Copiar ${count} ${count === 1 ? 'apartado vacío' : 'apartados vacíos'}`;
  };
  list.onchange = update; update();
}
function mountPanel() {
  panel = document.querySelector('[data-account-panel]');
  if (!panel) return;
  panel.innerHTML = `<header class="account-heading"><div><h2 id="odin-account-heading">Cuenta de Izar</h2>
    <p><strong data-account-name></strong> <span data-account-session role="status" aria-live="polite"></span></p></div>
    <button type="button" data-account-leave hidden>Cerrar sesión</button></header>
    <div class="account-confirm" data-account-confirm hidden><p>Volverás al modo local. Podrás volver a acceder a los datos de tu cuenta cuando inicies sesión.</p>
    <button type="button" data-account-confirm-leave>Cerrar sesión y volver al modo local</button><button type="button" data-account-cancel-leave>Cancelar</button></div>
    <section class="account-sync-panel" data-account-sync hidden></section>
    <p class="account-feedback" data-account-feedback role="status" aria-live="polite"></p>
    <details data-account-login><summary data-account-login-title>Iniciar sesión</summary>
      <p class="account-help">Entra con tu cuenta de Izar para sincronizar los datos entre dispositivos.</p>
      <form data-account-form><label>Usuario<input name="username" autocomplete="username" autocapitalize="characters" maxlength="32" required></label>
      <label>Contraseña<span class="account-password"><input name="password" type="password" autocomplete="current-password" maxlength="128" required><button type="button" data-account-show aria-label="Mostrar contraseña" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
      <div><button class="account-primary" type="submit">Iniciar sesión</button></div></form>
    </details>
    <details data-account-import hidden><summary>Incorporar datos del modo local</summary><p>Elige qué datos del modo local copiar a los apartados vacíos de tu cuenta. Los originales se conservan en el modo local.</p><div class="account-import-list" data-account-import-list></div><button type="button" data-account-copy>Copiar apartados vacíos</button></details>`;
  panel.querySelector('[data-account-name]').textContent = user ? user.username.toUpperCase() + ' ·' : '';
  panel.querySelector('[data-account-login]').open = !user;
  panel.querySelector('[data-account-import]').hidden = !user;
  panel.querySelector('[data-account-leave]').hidden = !user;
  sync?.attach(panel.querySelector('[data-account-sync]'));
  const form = panel.querySelector('form'), password = form.elements.namedItem('password');
  if (user) {
    const username = form.elements.namedItem('username');
    username.value = user.username.toUpperCase();
    username.readOnly = true;
  }
  panel.querySelector('[data-account-show]').onclick = event => {
    const show = password.type === 'password'; password.type = show ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    event.currentTarget.setAttribute('aria-pressed', String(show));
  };
  form.onsubmit = async event => {
    event.preventDefault(); if (busy || unavailable) return;
    const username = form.elements.namedItem('username').value.trim();
    const secret = password.value; password.value = ''; password.type = 'password';
    panel.querySelector('[data-account-show]').setAttribute('aria-pressed', 'false');
    panel.querySelector('[data-account-show]').setAttribute('aria-label', 'Mostrar contraseña');
    setBusy(true); feedback('Conectando con Izar…');
    try {
      await flushPendingLogout(profile);
      const result = await accountRequest('login', {data: {username, password: secret}});
      profile.select(result.user);
      window.odinProfileNavigation.reload('Abriendo tu perfil de Izar…');
    } catch (error) { feedback(error.message, true); setBusy(false); password.focus(); }
  };
  panel.querySelector('[data-account-import]').addEventListener('toggle', event => { if (event.currentTarget.open) renderImport(); });
  panel.querySelector('[data-account-copy]').onclick = () => {
    if (busy) return;
    const selected = new Set([...panel.querySelectorAll('[data-account-import-list] input:checked:not(:disabled)')].map(input => input.dataset.key));
    try {
      const count = copyGuestData(profile, plan.filter(row => selected.has(row.key)));
      if (count) window.odinProfileNavigation.reload('Incorporando los datos del modo local…');
    } catch (error) { renderImport(); feedback(error.message, true); }
  };
  panel.querySelector('[data-account-leave]').onclick = () => { panel.querySelector('[data-account-confirm]').hidden = false; };
  panel.querySelector('[data-account-cancel-leave]').onclick = () => { panel.querySelector('[data-account-confirm]').hidden = true; };
  panel.querySelector('[data-account-confirm-leave]').onclick = async () => {
    if (busy) return;
    setBusy(true); feedback('Cerrando la sesión de este equipo…');
    try {
      profile.queueLogout();
      try { await flushPendingLogout(profile); } catch { /* Retry centrally when the connection returns. */ }
      profile.leave(); window.odinProfileNavigation.reload('Volviendo al modo local…');
    } catch (error) { feedback(error.message, true); setBusy(false); }
  };
  if (unavailable) {
    setBusy(true); busy = false;
    feedback('El navegador no permite guardar datos. Revisa sus permisos de almacenamiento.', true);
  }
  renderSession();
}
function mount() {
  const nav = document.querySelector('.site-header nav');
  if (!nav || nav.querySelector('[data-open-account]')) return;
  const button = document.createElement('a'); button.href = accountUrl; button.className = 'odin-account-trigger';
  button.dataset.openAccount = '';
  button.setAttribute('aria-label', user ? `Sincronización de ${user.username.toUpperCase()}` : 'Iniciar sesión y sincronizar');
  button.title = button.getAttribute('aria-label');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span></span>';
  button.querySelector('span').textContent = user ? user.username.toUpperCase() : 'Cuenta';
  nav.append(button);
}
function initialize() { mount(); mountPanel(); void checkSession(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
else initialize();
new MutationObserver(mount).observe(document.documentElement, {childList: true, subtree: true});
window.addEventListener('online', () => { void checkSession(); });
