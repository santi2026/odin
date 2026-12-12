import {createAccountSync} from './account-sync.js';

function statusText(state, error, running) {
  if (running) return 'Sincronizando con la Raspberry…';
  if (!navigator.onLine) return 'Sin conexión. Los cambios se guardan en este equipo.';
  if (error) return error.message;
  if (state.more) return 'Recibiendo cambios de la Raspberry…';
  if (state.conflicts.length) return 'Hay versiones distintas que requieren tu elección.';
  if (state.pending) return 'Hay cambios pendientes de enviar.';
  if (state.invalid.length) return 'Algunos apartados requieren revisión.';
  if (!state.last) return 'Esperando la primera sincronización.';
  return 'Al día con la Raspberry.';
}

function button(text, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.onclick = action;
  return element;
}

function downloadVersions(values) {
  const blob = new Blob([JSON.stringify(values, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'odin-versiones-de-conflictos.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function displayValue(value) {
  if (value === null) return 'Sin datos en este apartado.';
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
}

export function startSyncUI(profile, label) {
  const engine = createAccountSync(profile);
  let container, timer, interval, running = false, stopped = false, error, blocked = false;
  let nextAttempt = 0, backoff = 15_000;
  let state = {pending: 0, conflicts: [], invalid: [], saved: [], last: null, more: false};
  let conflictSignature = '';
  let banner;

  function render() {
    const trigger = document.querySelector('[data-open-account]');
    if (trigger) {
      trigger.dataset.conflicts = state.conflicts.length ? String(state.conflicts.length) : '';
      const name = 'Cuenta: ' + profile.user.username.toUpperCase();
      trigger.setAttribute('aria-label', state.conflicts.length ? name + ' · conflictos por revisar' : name);
      trigger.title = trigger.getAttribute('aria-label');
    }
    if (!container) return;
    container.querySelector('[data-sync-status]').textContent = statusText(state, error, running);
    container.querySelector('[data-sync-pending]').textContent = state.pending ?
      `Apartados pendientes de enviar: ${state.pending}` : '';
    container.querySelector('[data-sync-last]').textContent = state.last ?
      'Último contacto ' + new Date(state.last).toLocaleString('es-ES') : '';
    container.querySelector('[data-sync-invalid]').textContent = state.invalid.length ?
      'Revisa el tamaño o formato de ' + state.invalid.map(label).join(', ') + '.' : '';
    container.querySelector('[data-sync-now]').disabled = running || !navigator.onLine;
    container.querySelector('[data-sync-recovery]').hidden = state.saved.length === 0;
    for (const action of container.querySelectorAll('[data-sync-choice]')) action.disabled = running;
    const signature = JSON.stringify(state.conflicts.map(row => [row.id, row.value, row.remote]));
    if (signature === conflictSignature) return;
    conflictSignature = signature;
    const list = container.querySelector('[data-sync-conflicts]');
    list.replaceChildren();
    for (const conflict of state.conflicts) {
      const row = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = label(conflict.id);
      row.append(heading);
      for (const [title, value] of [['En este equipo', conflict.value], ['En la Raspberry', conflict.remote.value]]) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = title + (value === null ? ' · Sin datos' : '');
        const content = document.createElement('pre');
        content.textContent = displayValue(value);
        details.append(summary, content);
        row.append(details);
      }
      const actions = document.createElement('div');
      actions.className = 'account-actions';
      for (const [title, choice] of [['Conservar este equipo', 'local'], ['Usar la Raspberry', 'remote']]) {
        const action = button(title, () => { void resolve(conflict, choice); });
        action.dataset.syncChoice = '';
        action.disabled = running;
        actions.append(action);
      }
      row.append(actions);
      list.append(row);
    }
    container.querySelector('[data-sync-conflict-help]').hidden = !state.conflicts.length;
  }

  function schedule(delay, allowHidden = false) {
    if (stopped || blocked || !navigator.onLine || (!allowHidden && document.hidden)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void run(); }, Math.max(delay, nextAttempt - Date.now()));
  }

  function exclusive(task) {
    if (!navigator.locks) return task();
    return navigator.locks.request(profile.channel('odin-account-sync'), {ifAvailable: true}, lock =>
      lock ? task() : null);
  }

  async function run(manual = false) {
    if (running || stopped || (!manual && (blocked || document.hidden)) || !navigator.onLine) return;
    if (!manual && Date.now() < nextAttempt) { schedule(nextAttempt - Date.now()); return; }
    running = true;
    render();
    let followup = false;
    try {
      const result = await exclusive(() => engine.run());
      state = result ?? await engine.status();
      followup = !result || state.more;
      error = undefined;
      blocked = false;
      nextAttempt = 0;
      backoff = 15_000;
    } catch (failure) {
      error = failure;
      try { state = await engine.status(); } catch { /* Keep the last readable status. */ }
      blocked = [401, 409].includes(failure.status);
      nextAttempt = Date.now() + backoff;
      backoff = Math.min(backoff * 2, 300_000);
    } finally {
      running = false;
      render();
      if (followup) schedule(2_000);
    }
  }

  async function resolve(conflict, choice) {
    if (running || stopped) return;
    running = true;
    render();
    try {
      const result = await exclusive(() => engine.resolve(conflict, choice));
      if (!result) throw new Error('Otra pestaña está sincronizando. Vuelve a intentarlo en unos segundos.');
      state = result;
      error = undefined;
      schedule(300);
    } catch (failure) {
      error = failure;
      try { state = await engine.status(); } catch { /* Keep the last visible result. */ }
    } finally {
      running = false;
      render();
    }
  }

  function announceRefresh() {
    if (banner) return;
    banner = document.createElement('aside');
    banner.className = 'account-sync-refresh';
    const message = document.createElement('span');
    message.setAttribute('role', 'status');
    message.textContent = 'Hay datos nuevos de la Raspberry. Actualiza la vista para seguir editando esos apartados.';
    banner.append(message, button('Actualizar vista', () => window.odinProfileNavigation.reload('Actualizando la vista…')));
    document.body.append(banner);
  }
  window.addEventListener('odin:sync-received', announceRefresh);
  window.addEventListener('odin:sync-local-change', () => {
    if (container && !running && (!navigator.onLine || Date.now() < nextAttempt)) {
      void engine.status().then(result => { if (!running) { state = result; render(); } }).catch(() => {});
    }
    schedule(1_500);
  });
  window.addEventListener('storage', event => { if (event.key) schedule(2_000); });
  window.addEventListener('online', () => { nextAttempt = 0; blocked = false; schedule(300); render(); });
  window.addEventListener('offline', () => { clearTimeout(timer); render(); });
  document.addEventListener('visibilitychange', () => schedule(900));
  window.addEventListener('odin:profile-changing', () => { stopped = true; clearTimeout(timer); clearInterval(interval); });
  interval = setInterval(() => schedule(0), 60_000);
  schedule(900);

  return {
    attach(section) {
      container = section;
      section.hidden = false;
      section.innerHTML = `<h3>Sincronización</h3>
        <p data-sync-status role="status" aria-live="polite"></p><p data-sync-pending></p>
        <p data-sync-last></p><p data-sync-invalid></p>
        <div class="account-actions"><button type="button" data-sync-now>Sincronizar ahora</button>
        <button type="button" data-sync-recovery hidden>Descargar versiones de conflictos resueltos</button></div>
        <p data-sync-conflict-help hidden>Compara las dos versiones. Al elegir una, se guarda una copia de ambas en este equipo.</p>
        <div class="account-sync-conflicts" data-sync-conflicts></div>
        <details><summary>Avisos de este equipo</summary><p>Activa las alarmas recibidas en el equipo donde quieras oírlas. El sonido de Cuenta atrás y las sesiones en marcha se gestionan por equipo.</p></details>`;
      section.querySelector('[data-sync-now]').onclick = () => { void run(true); };
      section.querySelector('[data-sync-recovery]').onclick = () => downloadVersions(state.saved);
      render();
      void engine.status().then(result => { if (!running) { state = result; render(); } })
        .catch(failure => { error = failure; render(); });
    },
  };
}
