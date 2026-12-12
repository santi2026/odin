import {accountRequest, flushPendingLogout, guestImportPlan, copyGuestData} from './account-client.js?v=2';
import {startSyncUI} from './account-sync-ui.js';
import {SECTIONS, buildBackup} from './preview-admin/admin-core.js?v=appearance-1&profiles=2';

const profile = window.odinProfile;
const unavailable = profile.id === 'unavailable';
const user = profile.user;
const label = key => SECTIONS.find(section => section.key === key || section.sizeKey === key)?.label ?? key;
const sync = user ? startSyncUI(profile, key => ({
  'odin-calendar-v1': 'Calendario, vacaciones y festivos',
  'odin-calculator-floating-size': 'Tamaño de la calculadora flotante',
}[key] ?? label(key))) : null;
let dialog, busy = false, verified = false, sessionMessage = '', plan = [];
const disabledBefore = new WeakMap();

function downloadBackup() {
  const value = buildBackup(profile.storage);
  const blob = new Blob([JSON.stringify(value, null, 2)], {type: 'application/json;charset=utf-8'});
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `odin-copia-${user ? user.username.toLowerCase() : 'local'}-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function feedback(message, error = false) {
  const node = dialog.querySelector('[data-account-feedback]');
  node.textContent = message; node.classList.toggle('is-error', error);
}
function setBusy(next) {
  busy = next;
  dialog.setAttribute('aria-busy', String(next));
  for (const control of dialog.querySelectorAll('button,input')) {
    if (next) { disabledBefore.set(control, control.disabled); control.disabled = true; }
    else control.disabled = disabledBefore.get(control) ?? false;
  }
}
async function checkSession() {
  if (unavailable || busy) return;
  try {
    await flushPendingLogout(profile);
    if (!user) { if (dialog?.open) renderSession(); return; }
    const result = await accountRequest('session');
    if (result.user?.id?.toLowerCase() !== user.id) throw Object.assign(new Error('La sesión de Izar pertenece a otra cuenta. Inicia sesión de nuevo para conectar este perfil.'), {status: 409});
    verified = true;
    sessionMessage = 'Sesión verificada con Izar.';
    if (result.user.username !== user.username) {
      profile.select(result.user); window.odinProfileNavigation.reload(); return;
    }
  } catch (error) { verified = false; sessionMessage = error.message; }
  if (dialog?.open) renderSession();
}
function renderSession() {
  dialog.querySelector('[data-account-session]').textContent = user ? sessionMessage || 'Comprobando la sesión de Izar…' :
    profile.pendingLogout?.() ? 'La sesión se ha cerrado en este equipo. El cierre en Izar está pendiente de conexión.' : 'Puedes continuar sin cuenta.';
  dialog.querySelector('[data-account-login-title]').textContent = user ? verified ? 'Cambiar de cuenta' : 'Conectar con Izar' : 'Iniciar sesión';
}
function renderImport() {
  const list = dialog.querySelector('[data-account-import-list]');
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
  const button = dialog.querySelector('[data-account-copy]');
  const update = () => {
    const count = list.querySelectorAll('input:checked:not(:disabled)').length;
    button.disabled = count === 0;
    button.textContent = `Copiar ${count} ${count === 1 ? 'apartado vacío' : 'apartados vacíos'}`;
  };
  list.onchange = update; update();
}
function mountDialog() {
  dialog = document.createElement('dialog');
  dialog.className = 'odin-account-dialog'; dialog.setAttribute('aria-labelledby', 'odin-account-heading');
  dialog.innerHTML = `<header><div><p class="account-eyebrow">ODÍN · IZAR</p><h2 id="odin-account-heading">Tu cuenta</h2></div><button type="button" class="account-close" data-account-close aria-label="Cerrar cuenta">×</button></header>
    <section class="account-current"><strong data-account-name></strong><p data-account-context></p><p data-account-session role="status" aria-live="polite"></p></section>
    <p class="account-storage-note">Los cambios se guardan primero en este navegador.</p>
    <section class="account-sync-panel" data-account-sync hidden></section>
    <p class="account-feedback" data-account-feedback role="status" aria-live="polite"></p>
    <details data-account-login><summary data-account-login-title>Iniciar sesión</summary>
      <form data-account-form><label>Usuario<input name="username" autocomplete="username" autocapitalize="characters" maxlength="32" required></label>
      <label>Contraseña<span class="account-password"><input name="password" type="password" autocomplete="current-password" maxlength="128" required><button type="button" data-account-show aria-label="Mostrar contraseña" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
      <p class="account-help">Usa tu cuenta de Administración de Izar. ODÍN no guarda la contraseña.</p><button class="account-primary" type="submit">Iniciar sesión</button></form>
    </details>
    <section class="account-actions"><button type="button" data-account-backup>Descargar copia de este perfil</button><a href="/preview-admin/">Copias y configuración →</a></section>
    <details data-account-import hidden><summary>Incorporar datos del modo local</summary><p>Marca los apartados que quieres copiar a tu cuenta en este equipo. Solo se copian apartados vacíos; los datos del modo local y los que ya tiene la cuenta se conservan.</p><div class="account-import-list" data-account-import-list></div><button type="button" data-account-copy>Copiar apartados vacíos</button></details>
    <section data-account-logout hidden><button type="button" data-account-leave>Cerrar sesión</button><div class="account-confirm" data-account-confirm hidden><p>Volverás al modo local. Los datos de esta cuenta se conservan en este navegador para retomarlos después.</p><button type="button" data-account-confirm-leave>Cerrar sesión y volver al modo local</button><button type="button" data-account-cancel-leave>Cancelar</button></div></section>`;
  document.body.append(dialog);
  dialog.querySelector('[data-account-name]').textContent = user ? user.username.toUpperCase() : 'Modo local';
  dialog.querySelector('[data-account-context]').textContent = user ? 'Perfil de esta cuenta en este navegador. Los demás usuarios tienen sus propios datos.' : 'Tus datos actuales permanecen en este dispositivo. Iniciar sesión no los traslada automáticamente.';
  dialog.querySelector('[data-account-login]').open = !user;
  dialog.querySelector('[data-account-import]').hidden = !user;
  dialog.querySelector('[data-account-logout]').hidden = !user;
  sync?.attach(dialog.querySelector('[data-account-sync]'));
  const form = dialog.querySelector('form'), password = form.elements.namedItem('password');
  if (user) form.elements.namedItem('username').value = user.username.toUpperCase();
  dialog.querySelector('[data-account-close]').onclick = () => { if (!busy) dialog.close(); };
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    password.value = ''; password.type = 'password';
    const reveal = dialog.querySelector('[data-account-show]');
    reveal.setAttribute('aria-label', 'Mostrar contraseña'); reveal.setAttribute('aria-pressed', 'false');
    dialog.querySelector('[data-account-confirm]').hidden = true;
  });
  dialog.querySelector('[data-account-show]').onclick = event => {
    const show = password.type === 'password'; password.type = show ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    event.currentTarget.setAttribute('aria-pressed', String(show));
  };
  form.onsubmit = async event => {
    event.preventDefault(); if (busy || unavailable) return;
    const username = form.elements.namedItem('username').value.trim();
    const secret = password.value; password.value = ''; password.type = 'password';
    dialog.querySelector('[data-account-show]').setAttribute('aria-pressed', 'false');
    dialog.querySelector('[data-account-show]').setAttribute('aria-label', 'Mostrar contraseña');
    setBusy(true); feedback('Conectando con Izar…');
    try {
      await flushPendingLogout(profile);
      const result = await accountRequest('login', {data: {username, password: secret}});
      profile.select(result.user);
      window.odinProfileNavigation.reload();
    } catch (error) { feedback(error.message, true); setBusy(false); password.focus(); }
  };
  dialog.querySelector('[data-account-backup]').onclick = () => {
    try { downloadBackup(); feedback('Copia descargada del perfil que estás utilizando.'); }
    catch { feedback('No se pudo crear la copia. No se ha modificado ningún dato.', true); }
  };
  dialog.querySelector('[data-account-import]').addEventListener('toggle', event => { if (event.currentTarget.open) renderImport(); });
  dialog.querySelector('[data-account-copy]').onclick = () => {
    if (busy) return;
    const selected = new Set([...dialog.querySelectorAll('[data-account-import-list] input:checked:not(:disabled)')].map(input => input.dataset.key));
    try {
      const count = copyGuestData(profile, plan.filter(row => selected.has(row.key)));
      if (count) window.odinProfileNavigation.reload();
    } catch (error) { renderImport(); feedback(error.message, true); }
  };
  dialog.querySelector('[data-account-leave]').onclick = () => { dialog.querySelector('[data-account-confirm]').hidden = false; };
  dialog.querySelector('[data-account-cancel-leave]').onclick = () => { dialog.querySelector('[data-account-confirm]').hidden = true; };
  dialog.querySelector('[data-account-confirm-leave]').onclick = async () => {
    if (busy) return;
    setBusy(true); feedback('Cerrando la sesión de este equipo…');
    try {
      profile.queueLogout();
      try { await flushPendingLogout(profile); } catch { /* Retry centrally when the connection returns. */ }
      profile.leave(); window.odinProfileNavigation.reload();
    } catch (error) { feedback(error.message, true); setBusy(false); }
  };
  if (unavailable) {
    setBusy(true); busy = false;
    dialog.querySelector('[data-account-close]').disabled = false;
    feedback('El navegador no permite guardar datos. Revisa sus permisos de almacenamiento.', true);
  }
  renderSession();
}
function mount() {
  const nav = document.querySelector('.site-header nav');
  if (!nav || nav.querySelector('[data-open-account]')) return;
  const button = document.createElement('button'); button.type = 'button'; button.className = 'odin-account-trigger';
  button.dataset.openAccount = ''; button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', user ? `Cuenta: ${user.username.toUpperCase()}` : 'Cuenta · modo local');
  button.title = button.getAttribute('aria-label');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span></span>';
  button.querySelector('span').textContent = user ? user.username.toUpperCase() : 'Cuenta';
  nav.append(button);
  button.onclick = () => {
    if (!dialog) mountDialog();
    if (user && dialog.querySelector('[data-account-import]').open) renderImport();
    dialog.showModal(); void checkSession();
  };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
else mount();
new MutationObserver(mount).observe(document.documentElement, {childList: true, subtree: true});
window.addEventListener('online', () => { void checkSession(); });
void checkSession();
