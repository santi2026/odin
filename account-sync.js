import {ACCOUNT_STORAGE_KEYS, validSyncRequest, SYNC_VERSION} from './account-data.js';
import {sharedValue, deviceValue} from './sync-values.js';
import {accountRequest} from './account-client.js?v=2';

const empty = {revision: 0, value: null};
const limit = 10;
const initial = () => ({generation: 0, cursor: 0, more: false, base: {}, remote: {}, sent: {}, saved: {}, last: null});
const known = new Set(ACCOUNT_STORAGE_KEYS);

function finished(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el estado de sincronización.'));
  });
}

export function openSyncRepository(id, factory = indexedDB) {
  const ready = new Promise((resolve, reject) => {
    const request = factory.open('odin-account-sync', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('profiles');
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  return {
    async transact(change) {
      const db = await ready;
      const tx = db.transaction('profiles', change ? 'readwrite' : 'readonly');
      const done = finished(tx);
      const table = tx.objectStore('profiles');
      let state, failure;
      const read = table.get(id);
      read.onsuccess = () => {
        state = read.result ?? initial();
        if (!change) return;
        try {
          if (change(state) === false) return;
          state.generation++;
          table.put(state, id);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      try { await done; } catch (error) { throw failure ?? error; }
      return state;
    },
  };
}

function inspect(profile, state) {
  const items = [], invalid = [];
  for (const id of ACCOUNT_STORAGE_KEYS) {
    const raw = profile.storage.getItem(id);
    let value;
    try { value = sharedValue(id, raw); } catch { invalid.push(id); continue; }
    const base = state.base[id] ?? empty;
    const remote = state.remote[id] ?? empty;
    const pending = value !== base.value;
    const remoteChanged = remote.revision !== base.revision &&
      (remote.value !== base.value || (!base.revision && remote.value === null));
    const conflict = pending && remoteChanged && remote.value !== value;
    items.push({id, raw, value, base, remote, pending, conflict});
  }
  return {items, invalid};
}

function apply(profile, item) {
  const value = deviceValue(item.id, item.remote.value, item.raw);
  // Compare the physical value again so device activity is preserved as well.
  if (profile.storage.getItem(item.id) !== item.raw) return false;
  profile.applySyncValue(item.id, value, item.raw);
  return true;
}

function reconcile(profile, state) {
  for (const [id, sent] of Object.entries(state.sent ?? {})) {
    const remote = state.remote[id] ?? empty;
    if (remote.revision <= sent.baseRevision) continue;
    if (remote.value === sent.value && remote.revision > (state.base[id]?.revision ?? 0)) state.base[id] = remote;
    delete state.sent[id];
  }
  for (const item of inspect(profile, state).items) {
    const {id, value, base, remote, conflict} = item;
    if (remote.revision === base.revision || conflict) continue;
    if (remote.value === value || remote.value === base.value) state.base[id] = remote;
    else if (value === base.value && apply(profile, item)) state.base[id] = remote;
  }
}

function updateRemote(state, row) {
  if ((state.remote[row.id]?.revision ?? 0) < row.revision) state.remote[row.id] = row;
}

function hasFirstSyncDifferences(profile, state) {
  return ACCOUNT_STORAGE_KEYS.some(id => {
    const remote = state.remote[id]?.value ?? null;
    return [profile.storage.getItem(id), profile.guestValue(id)].some(raw => {
      if (raw === null) return false;
      try { return sharedValue(id, raw) !== remote; } catch { return true; }
    });
  });
}

function validResponse(result, input) {
  const fail = () => { throw new Error('ODÍN ha recibido una respuesta de sincronización no válida.'); };
  if (result?.version !== SYNC_VERSION || !Number.isSafeInteger(result.cursor) || result.cursor < input.cursor ||
      typeof result.more !== 'boolean' || typeof result.deferred !== 'boolean' ||
      !['updates', 'accepted', 'conflicts'].every(key => Array.isArray(result[key]))) fail();
  let cursor = input.cursor;
  const sent = new Map(input.changes.map(row => [row.id, row.value]));
  const rowOf = (row, min) => {
    if (!row || !known.has(row.id) || !Number.isSafeInteger(row.revision) || row.revision < min) fail();
    return row;
  };
  const sharedRow = (raw, min) => {
    const row = rowOf(raw, min);
    return {id: row.id, revision: row.revision, value: sharedValue(row.id, row.value)};
  };
  const updates = result.updates.map(raw => {
    const row = sharedRow(raw, cursor + 1);
    cursor = row.revision;
    return row;
  });
  if (cursor !== result.cursor || (result.more && cursor === input.cursor && !input.changes.length)) fail();
  function sentRow(row) {
    if (!sent.has(row.id)) fail();
    const value = sent.get(row.id);
    sent.delete(row.id);
    return value;
  }
  const accepted = result.accepted.map(raw => {
    const row = rowOf(raw, 1);
    return {id: row.id, revision: row.revision, value: sentRow(row)};
  });
  const conflicts = result.conflicts.map(raw => {
    const row = sharedRow(raw, 0);
    sentRow(row);
    if (!row.revision && row.value !== null) fail();
    return row;
  });
  if (!result.deferred && sent.size) fail();
  return {...result, updates, accepted, conflicts};
}

function batch(items, cursor) {
  const input = {version: SYNC_VERSION, cursor, changes: []};
  const oversized = [];
  for (const item of items) {
    if (!item.pending || item.conflict) continue;
    const row = {id: item.id, baseRevision: item.base.revision, value: item.value};
    if (!validSyncRequest({...input, changes: [row]})) { oversized.push(item.id); continue; }
    input.changes.push(row);
    if (!validSyncRequest(input)) { input.changes.pop(); break; }
  }
  return {input, oversized};
}

export function createAccountSync(profile, {repository, request, now = Date.now, reviewFirstSync = false} = {}) {
  if (!profile.user) throw new Error('La sincronización requiere una cuenta de Izar.');
  const repo = repository ?? openSyncRepository(profile.id);
  const send = request ?? (input => accountRequest('sync', {data: input, user: profile.user}));
  let running;

  async function exchange(state, input) {
    if (input.changes.length) {
      let prepared = false;
      state = await repo.transact(current => {
        if (current.generation !== state.generation) return false;
        current.sent ??= {};
        for (const row of input.changes) current.sent[row.id] = row;
        prepared = true;
      });
      if (!prepared) return {next: state, committed: false};
    }
    profile.assertCurrent();
    if (profile.pendingLogout()) throw new Error('La sesión se está cerrando.');
    const result = validResponse(await send(input), input);
    let committed = false;
    const next = await repo.transact(current => {
      if (current.generation !== state.generation) return false;
      profile.assertCurrent();
      if (profile.pendingLogout()) return false;
      for (const row of result.updates) updateRemote(current, row);
      for (const row of result.conflicts) updateRemote(current, row);
      for (const row of result.accepted) {
        updateRemote(current, row);
        current.base[row.id] = row;
        if (current.sent) delete current.sent[row.id];
      }
      for (const row of result.conflicts) if (current.sent) delete current.sent[row.id];
      current.cursor = result.cursor;
      current.more = result.more;
      if (reviewFirstSync && !current.last && !current.firstSyncReview) current.firstSyncReview = 'checking';
      if (!current.more && current.firstSyncReview === 'checking') {
        current.firstSyncReview = hasFirstSyncDifferences(profile, current) ? 'required' : 'complete';
      }
      current.last = now();
      if (!current.more && current.firstSyncReview !== 'required') reconcile(profile, current);
      committed = true;
    });
    return {next, committed};
  }

  async function cycle() {
    // Pull first, including on a fresh install. An empty profile must adopt earlier data.
    let state = await repo.transact();
    let pull = true;
    for (let step = 0; step < limit; step++) {
      profile.assertCurrent();
      if (profile.pendingLogout() || state.firstSyncReview === 'required') return describe(state);
      const {items} = inspect(profile, state);
      const {input} = batch(pull || state.more ? [] : items, state.cursor);
      if (!pull && !state.more && !input.changes.length) return describe(state);
      const {next, committed} = await exchange(state, input);
      state = next;
      pull = !committed || state.more;
    }
    return describe(state, true);
  }

  function describe(state, continuation = false) {
    const {items, invalid} = inspect(profile, state);
    invalid.push(...batch(items, state.cursor).oversized);
    return {
      conflicts: state.more || state.firstSyncReview === 'required' ? [] : items.filter(item => item.conflict),
      pending: items.filter(item => item.pending && !item.conflict && !invalid.includes(item.id)).length,
      saved: Object.values(state.saved),
      invalid: [...new Set(invalid)], last: state.last, more: state.more || continuation,
      firstSyncRequired: state.firstSyncReview === 'required', firstSyncBackups: state.firstSyncBackups ?? [],
    };
  }

  function checkChoice(state, preview) {
    if (state.more) throw new Error('Espera a que termine de descargarse la última versión.');
    const item = inspect(profile, state).items.find(row => row.id === preview.id);
    if (!item?.conflict || item.value !== preview.value || item.remote.revision !== preview.remote.revision ||
        item.remote.value !== preview.remote.value) throw new Error('Los datos han cambiado. Compara de nuevo las dos versiones.');
    return item;
  }

  return {
    status: async () => describe(await repo.transact()),
    run() {
      if (!running) running = cycle().finally(() => { running = undefined; });
      return running;
    },
    async approveFirstSync(makeBackups) {
      const state = await repo.transact(current => {
        profile.assertCurrent();
        if (profile.pendingLogout()) throw new Error('La sesión se está cerrando.');
        if (current.firstSyncReview !== 'required') return false;
        if (makeBackups) current.firstSyncBackups = makeBackups();
        current.firstSyncReview = 'complete';
      });
      return describe(state);
    },
    async resolve(preview, choice) {
      if (choice !== 'local' && choice !== 'remote') throw new Error('Elige una de las dos versiones.');
      // Commit the recovery copy before replacing anything in browser storage.
      await repo.transact(state => {
        const item = checkChoice(state, preview);
        state.saved[item.id] = {id: item.id, at: now(), device: item.value, server: item.remote.value, kept: choice};
      });
      const state = await repo.transact(state => {
        const item = checkChoice(state, preview);
        if (choice === 'remote' && !apply(profile, item)) throw new Error('Los datos han cambiado. Compara de nuevo las dos versiones.');
        // Keeping local explicitly authorizes a push based on the displayed remote revision.
        state.base[item.id] = item.remote;
      });
      return describe(state);
    },
  };
}
