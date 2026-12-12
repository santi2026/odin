import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile, readdir} from 'node:fs/promises';
import vm from 'node:vm';
import '../profile-bootstrap.js';
import {guestImportPlan, copyGuestData, flushPendingLogout, accountRequest} from '../account-client.js';
import {buildBackup, applySections, resetSections} from '../preview-admin/admin-core.js';
import {ACCOUNT_STORAGE_KEYS} from '../account-data.js';

const {create, selectedKey, prefix} = globalThis.OdinProfiles;
const alice = {id: '10000000-0000-4000-8000-000000000001', username: 'ALICE'};
const bob = {id: '10000000-0000-4000-8000-000000000002', username: 'BOB'};
function storage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; }};
}
const favoriteKey = 'odin-catalog-preferences-v1';

test('local data stays in place; two account profiles and their backups remain separate through login/logout', () => {
  const raw = storage({[favoriteKey]: '{"favorites":["guest-tool"]}', unrelated: 'other app'});
  const guest = create(raw); guest.select(alice);
  const a = create(raw);
  assert.equal(a.storage.getItem(favoriteKey), null);
  assert.equal(raw.getItem(favoriteKey), '{"favorites":["guest-tool"]}');
  a.storage.setItem(favoriteKey, '{"favorites":["alice-tool"]}');
  a.storage.setItem('odin-calculator-v1', '{"history":[{"id":"alice-calculation"}]}');
  assert.equal(buildBackup(a.storage, ['catalogo']).secciones.catalogo.favorites[0], 'alice-tool');
  a.select(bob); const b = create(raw);
  assert.equal(b.storage.getItem(favoriteKey), null);
  applySections(b.storage, {catalogo: {favorites: ['bob-tool'], order: []}}, ['catalogo'], 'replace');
  assert.equal(buildBackup(b.storage, ['catalogo']).secciones.catalogo.favorites[0], 'bob-tool');
  resetSections(b.storage, ['catalogo']);
  assert.equal(b.storage.getItem(favoriteKey), null);
  b.leave(); const returned = create(raw);
  assert.equal(returned.storage.getItem(favoriteKey), '{"favorites":["guest-tool"]}');
  returned.select(alice);
  const again = create(raw);
  assert.equal(again.storage.getItem('odin-calculator-v1'), '{"history":[{"id":"alice-calculation"}]}');
  assert.equal(raw.getItem('unrelated'), 'other app');
});

test('stale tabs cannot read, write, clear or select into a different profile', () => {
  const raw = storage(); const old = create(raw); old.select(alice); const a = create(raw); a.select(bob);
  for (const operation of [() => old.storage.setItem(favoriteKey, '{}'), () => a.storage.setItem(favoriteKey, '{}'),
    () => a.storage.getItem(favoriteKey), () => a.storage.clear(), () => a.leave(), () => a.select(alice)]) {
    assert.throws(operation, /cuenta ha cambiado/);
  }
  assert.equal(create(raw).id, bob.id);
});

test('clear and storage events are scoped, including alarms, snoozes, locks and calculator channels', () => {
  const raw = storage({[favoriteKey]: '{"guest":true}', unrelated: 'keep'});
  create(raw).select(alice); const a = create(raw);
  a.storage.setItem('odin-alert-master-v1', '{"snoozed":true}');
  a.storage.setItem('odin-alert-lock-v1', '{"owner":"alice"}');
  assert.equal(a.storage.length, 2);
  assert.throws(() => a.storage.setItem(selectedKey, '{}'), /ajena/);
  assert.throws(() => a.storage.setItem('unrelated', '{}'), /ajena/);
  a.select(bob); const b = create(raw);
  assert.equal(b.storage.getItem('odin-alert-master-v1'), null);
  assert.notEqual(a.channel('calculator'), b.channel('calculator'));
  assert.equal(b.logicalEventKey(prefix + alice.id + ':' + favoriteKey), null);
  assert.equal(b.logicalEventKey(favoriteKey), null);
  assert.equal(b.logicalEventKey(prefix + bob.id + ':' + favoriteKey), favoriteKey);
  b.storage.setItem(favoriteKey, '{}'); b.storage.clear();
  assert.equal(raw.getItem(prefix + alice.id + ':odin-alert-master-v1'), '{"snoozed":true}');
  b.leave(); const guest = create(raw);
  assert.equal(guest.storage.getItem(favoriteKey), '{"guest":true}');
  guest.storage.clear(); assert.equal(raw.getItem('unrelated'), 'keep');
  assert.equal(raw.getItem(prefix + alice.id + ':odin-alert-master-v1'), '{"snoozed":true}');
});

test('explicit local import preserves IDs and originals, skips occupied data, and rejects a changed preview', () => {
  const calendar = '{"vacations":[{"id":"original-id","name":"Verano"}]}';
  const raw = storage({'odin-calendar-v1': calendar, [favoriteKey]: '{"favorites":["guest"]}'});
  create(raw).select(alice); const a = create(raw);
  a.storage.setItem(favoriteKey, '{"favorites":["account"]}');
  const plan = guestImportPlan(a);
  assert.equal(plan.find(row => row.key === favoriteKey).state, 'occupied');
  assert.equal(copyGuestData(a, plan), 1);
  assert.equal(a.storage.getItem('odin-calendar-v1'), calendar);
  assert.equal(raw.getItem('odin-calendar-v1'), calendar);
  assert.equal(a.storage.getItem(favoriteKey), '{"favorites":["account"]}');
  assert.throws(() => copyGuestData(a, plan), /datos han cambiado/);
});

test('quota failure rolls back the copy, leaving guest and existing account values intact', () => {
  const raw = storage({'odin-calendar-v1': '{}', [favoriteKey]: '{}'});
  create(raw).select(alice); const a = create(raw), plan = guestImportPlan(a), originalSet = raw.setItem;
  let writes = 0;
  raw.setItem = (key, value) => { if (++writes === 2) throw new Error('quota'); originalSet(key, value); };
  assert.throws(() => copyGuestData(a, plan), /modo local se conservan/);
  assert.equal(a.storage.getItem('odin-calendar-v1'), null);
  assert.equal(a.storage.getItem(favoriteKey), null);
  assert.equal(raw.getItem('odin-calendar-v1'), '{}');
  assert.equal(raw.getItem(favoriteKey), '{}');
});

test('offline logout returns to local mode and retries once before any next login, without storing credentials', async () => {
  const raw = storage(); create(raw).select(alice); const a = create(raw);
  a.queueLogout();
  await assert.rejects(flushPendingLogout(a, async () => { throw new Error('offline'); }), /No hay conexión/);
  a.leave(); const guest = create(raw);
  assert.equal(guest.pendingLogout().id, alice.id);
  let calls = 0, release;
  const fetcher = async (path, options) => {
    calls++; assert.equal(path, '/api/odin/logout');
    assert.equal(options.headers['X-ODIN-Account'], alice.id);
    assert.equal(options.credentials, 'same-origin');
    await new Promise(resolve => { release = resolve; });
    return Response.json({ok: true});
  };
  const first = flushPendingLogout(guest, fetcher), second = flushPendingLogout(guest, fetcher);
  assert.equal(first, second); release(); await Promise.all([first, second]);
  assert.equal(calls, 1); assert.equal(guest.pendingLogout(), null);
  const allValues = Array.from({length: raw.length}, (_, index) => raw.getItem(raw.key(index))).join();
  assert.equal(/password|token|secret/.test(allValues), false);
  await assert.rejects(accountRequest('login', {data: {username: 'FAKE', password: 'fictional'}, fetcher: async () => Response.json({}, {status: 503})}), /Izar no está disponible/);
});

test('native events from another profile are suppressed and current events are translated exactly once', async () => {
  const source = await readFile(new URL('../profile-bootstrap.js', import.meta.url), 'utf8');
  const raw = storage({[selectedKey]: JSON.stringify(alice)}), listeners = [], received = [];
  const dispatch = event => {
    event.stopImmediatePropagation = () => { event.stopped = true; };
    for (const callback of listeners) { callback(event); if (event.stopped) break; }
  };
  let reloads = 0, closed = 0;
  const window = {localStorage: raw, addEventListener: (name, callback) => { if (name === 'storage') listeners.push(callback); },
    dispatchEvent: event => { if (event.type === 'storage') dispatch(event); }, location: {reload() { reloads++; }}};
  const document = {documentElement: {append() {}}, body: {}, createElement: () => ({setAttribute() {}, style: {}})};
  class StorageEvent { constructor(type, data) { this.type = type; Object.assign(this, data); } }
  vm.runInNewContext(source, {window, document, Event, StorageEvent});
  listeners.push(event => received.push({key: event.key, value: event.newValue}));
  dispatch(new StorageEvent('storage', {key: prefix + bob.id + ':' + favoriteKey, newValue: 'bob', storageArea: raw}));
  dispatch(new StorageEvent('storage', {key: favoriteKey, newValue: 'guest', storageArea: raw}));
  assert.equal(received.length, 0);
  dispatch(new StorageEvent('storage', {key: prefix + alice.id + ':' + favoriteKey, newValue: 'alice', storageArea: raw}));
  assert.deepEqual(received, [{key: favoriteKey, value: 'alice'}]);
  window.odinProfileNavigation.register({close() { closed++; }});
  dispatch(new StorageEvent('storage', {key: selectedKey, newValue: JSON.stringify(bob), storageArea: raw}));
  assert.equal(reloads, 1); assert.equal(closed, 1); assert.equal(document.body.inert, true);
});

test('every page boots the profile before theme and every persistent tool explicitly imports scoped storage', async () => {
  const root = new URL('../', import.meta.url);
  for (const folder of (await readdir(root)).filter(name => name === 'preview' || name.startsWith('preview-'))) {
    const html = await readFile(new URL(`${folder}/index.html`, root), 'utf8');
    const boot = html.indexOf('/profile-bootstrap.js?v=2'), theme = html.indexOf('/theme.js?v=5');
    assert.ok(boot > 0 && boot < theme && theme < html.indexOf('</head>'), folder);
  }
  const folders = (await readdir(root)).filter(name => name === 'preview' || name.startsWith('preview-'));
  const files = ['theme.js','countdown-data.js','countdown-general.js','alert-sources.js','master-alert.js','time-center.js'];
  for (const folder of folders) for (const name of await readdir(new URL(folder + '/', root))) {
    if (name.endsWith('.js')) files.push(folder + '/' + name);
  }
  for (const path of files) {
    const source = await readFile(new URL(path, root), 'utf8');
    if (/\blocalStorage\b/.test(source)) assert.ok(path === 'theme.js' ? source.includes('window.odinProfile?.storage') :
      /^import \{(?:liveStorage as )?localStorage\} from ['"].*profile-store\.js(?:\?v=2)?['"];/.test(source), path);
  }
  for (const key of ACCOUNT_STORAGE_KEYS) assert.ok(key.startsWith('odin'));
});
