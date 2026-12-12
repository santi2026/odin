// Parser-blocking: bind the document to one profile before theme or tools read data.
// Storage.prototype and the browser's localStorage object are never patched.
(() => {
  const SELECTED = 'odin-selected-account-v1';
  const PENDING = 'odin-pending-account-logout-v1';
  const PREFIX = 'odin-profile-v1:';
  const REFRESH = 'odin-sync-refresh-v1';
  const ownKey = key => typeof key === 'string' && (key.startsWith('odin-') || key.startsWith('odin:')) &&
    key !== SELECTED && key !== PENDING && key !== REFRESH && key !== 'odin-language-v1' && !key.startsWith(PREFIX);
  function account(value) {
    try {
      const user = JSON.parse(value);
      return user && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) &&
        typeof user.username === 'string' && /^[a-z0-9][a-z0-9._-]{2,31}$/i.test(user.username)
        ? {id: user.id.toLowerCase(), username: user.username} : null;
    } catch { return null; }
  }
  function create(raw, announce = () => {}) {
    const user = account(raw.getItem(SELECTED));
    const id = user?.id ?? 'local';
    const prefix = user ? PREFIX + user.id + ':' : '';
    const refreshKey = prefix + REFRESH;
    const readRefresh = () => JSON.parse(raw.getItem(refreshKey) ?? '{}');
    const seen = readRefresh();
    const physical = key => {
      if (!ownKey(key)) throw new Error('Clave ajena al perfil de ODÍN.');
      return prefix + key;
    };
    function assertCurrent() {
      if ((account(raw.getItem(SELECTED))?.id ?? 'local') !== id) {
        throw new Error('La cuenta ha cambiado. Recarga ODÍN antes de continuar.');
      }
    }
    function assertWritable(key) {
      assertCurrent();
      if (user && seen[key] !== readRefresh()[key]) {
        announce('odin:sync-received', key);
        throw new Error('Hay una versión nueva de este apartado. Actualiza la vista para seguir editando.');
      }
    }
    function setValue(key, value) {
      const target = physical(key), next = String(value);
      if (raw.getItem(target) === next) return;
      raw.setItem(target, next);
      if (user) announce('odin:sync-local-change', key);
    }
    const storage = Object.freeze({
      getItem(key) { assertCurrent(); return raw.getItem(physical(key)); },
      setItem(key, value) {
        assertWritable(key);
        setValue(key, value);
      },
      removeItem(key) {
        assertWritable(key);
        const target = physical(key);
        if (raw.getItem(target) === null) return;
        raw.removeItem(target);
        if (user) announce('odin:sync-local-change', key);
      },
      key(index) {
        assertCurrent();
        const keys = [];
        for (let n = 0; n < raw.length; n++) {
          const key = raw.key(n);
          if (prefix ? key?.startsWith(prefix) && ownKey(key.slice(prefix.length)) : ownKey(key)) {
            keys.push(prefix ? key.slice(prefix.length) : key);
          }
        }
        return keys[index] ?? null;
      },
      get length() { let n = 0; while (this.key(n) !== null) n++; return n; },
      clear() { const keys = Array.from({length: this.length}, (_, index) => this.key(index)); for (const key of keys) this.removeItem(key); },
    });
    return Object.freeze({
      id, user, storage, assertCurrent,
      // The alert engine reads the current value again before each synchronous update.
      liveStorage: Object.freeze({
        getItem: storage.getItem,
        setItem(key, value) { assertCurrent(); setValue(key, value); },
      }),
      refreshKey,
      applySyncValue(key, value, expected) {
        assertCurrent();
        if (!user) throw new Error('Inicia sesión antes de sincronizar.');
        const target = physical(key);
        if (raw.getItem(target) !== expected) throw new Error('El apartado ha cambiado mientras se sincronizaba.');
        if (expected === value) return;
        // Mark open views before replacing their stored data. A stale form cannot overwrite it.
        const refresh = readRefresh();
        refresh[key] = globalThis.crypto.randomUUID();
        raw.setItem(refreshKey, JSON.stringify(refresh));
        if (value === null) raw.removeItem(target);
        else raw.setItem(target, value);
        announce('odin:sync-received', key);
      },
      select(next) {
        assertCurrent();
        const validated = account(JSON.stringify(next));
        if (!validated) throw new Error('La identidad recibida de Izar no es válida.');
        raw.setItem(SELECTED, JSON.stringify(validated));
      },
      leave() { assertCurrent(); raw.removeItem(SELECTED); },
      pendingLogout() { return account(raw.getItem(PENDING)); },
      queueLogout() { assertCurrent(); if (user) raw.setItem(PENDING, JSON.stringify(user)); },
      clearLogout(userId) { if (account(raw.getItem(PENDING))?.id === userId) raw.removeItem(PENDING); },
      guestValue(key) { assertCurrent(); return raw.getItem(physical(key).slice(prefix.length)); },
      logicalEventKey(key) {
      if (key === null || key === SELECTED || key === refreshKey) return null;
        if (prefix) return key.startsWith(prefix) && ownKey(key.slice(prefix.length)) ? key.slice(prefix.length) : null;
        return ownKey(key) ? key : null;
      },
      channel(name) { return name + ':' + id; },
    });
  }
  globalThis.OdinProfiles = Object.freeze({create, selectedKey: SELECTED, prefix: PREFIX});
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const profile = create(window.localStorage, (type, key) =>
      window.dispatchEvent(new CustomEvent(type, {detail: {key}})));
    window.odinProfile = profile;
    const floating = new Set();
    const relayed = new WeakSet();
    let changing = false;
    window.odinProfileNavigation = Object.freeze({
      register(host) { if (host && host !== window) floating.add(host); },
      reload(message = 'Cambiando de cuenta…') {
        if (changing) return;
        changing = true;
        window.dispatchEvent(new Event('odin:profile-changing'));
        for (const host of floating) { try { host.close(); } catch {} }
        const cover = document.createElement('div');
        cover.setAttribute('role', 'status'); cover.textContent = message;
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:Canvas;color:CanvasText;font:18px system-ui';
        document.documentElement.append(cover);
        if (document.body) document.body.inert = true;
        window.location.reload();
      },
    });
    window.addEventListener('storage', event => {
      if (relayed.has(event)) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      if (event.key === SELECTED || event.key === null) {
        event.stopImmediatePropagation();
        window.odinProfileNavigation.reload();
        return;
      }
      if (profile.user && event.key === profile.refreshKey) {
        event.stopImmediatePropagation();
        window.dispatchEvent(new CustomEvent('odin:sync-received'));
        return;
      }
      // Suppress other users' payloads, including unprefixed events from local mode.
      const logical = profile.logicalEventKey(event.key);
      if (event.key !== logical) {
        event.stopImmediatePropagation();
        if (logical !== null) {
          const mapped = new StorageEvent('storage', {key: logical, oldValue: event.oldValue, newValue: event.newValue,
            url: event.url, storageArea: window.localStorage});
          relayed.add(mapped); window.dispatchEvent(mapped);
        }
      }
    }, true);
  } catch {
    // Fail closed rather than silently writing account data to the local profile.
    window.odinProfile = Object.freeze({id: 'unavailable', user: null, storage: Object.freeze({
      getItem() { return null; }, setItem() { throw new Error('El navegador no permite guardar los datos.'); },
      removeItem() { throw new Error('El navegador no permite guardar los datos.'); },
    })});
  }
})();
