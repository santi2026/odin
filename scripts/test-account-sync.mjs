import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAccountSync} from '../account-sync.js';
import {sharedValue, deviceValue} from '../sync-values.js';
import {openOdinStore} from '../services/odin-sync/store.mjs';
import {accountRequest} from '../account-client.js';
import '../profile-bootstrap.js';

const user = {id: '10000000-0000-4000-8000-000000000001', username: 'PRUEBA'};
const other = {id: '10000000-0000-4000-8000-000000000002', username: 'OTRA'};
const favorites = 'odin-catalog-preferences-v1';
const theme = 'odin-appearance-v1';
const catalog = favorites => JSON.stringify({favorites});
const appearance = mode => JSON.stringify({mode});

function repository() {
  let persisted;
  return {async transact(change) {
    const state = structuredClone(persisted ?? {generation: 0, cursor: 0, more: false, base: {}, remote: {}, saved: {}, last: null});
    if (change && change(state) !== false) {
      state.generation++;
      persisted = structuredClone(state);
    }
    return state;
  }};
}

function device(server, account = user) {
  const values = new Map([[globalThis.OdinProfiles.selectedKey, JSON.stringify(account)]]);
  const raw = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)};
  const repo = repository();
  const open = () => globalThis.OdinProfiles.create(raw);
  let profile = open();
  const sync = (send = input => server.sync(account.id, input), settings = {}) =>
    createAccountSync(profile, {repository: repo, request: send, ...settings});
  return {
    sync, raw, repo, reopen() { profile = open(); }, get profile() { return profile; },
    read: key => profile.storage.getItem(key), store: (key, value) => profile.storage.setItem(key, value),
    remove: key => profile.storage.removeItem(key),
  };
}

test('first sync pauses before applying different data and persists the preventive copy before continuing', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const existing = device(server);
  existing.store(favorites, catalog(['remote']));
  await existing.sync().run();

  const fresh = device(server);
  fresh.raw.setItem(favorites, catalog(['guest']));
  fresh.store(theme, appearance('light'));
  const sync = () => fresh.sync(undefined, {reviewFirstSync: true});
  assert.equal((await sync().run()).firstSyncRequired, true);
  assert.equal(fresh.read(favorites), null);
  assert.equal(existing.read(theme), null);
  fresh.reopen();
  assert.equal((await sync().run()).firstSyncRequired, true);
  await assert.rejects(sync().approveFirstSync(() => { throw new Error('Backup failed'); }), /Backup failed/);
  assert.equal((await sync().status()).firstSyncRequired, true);
  assert.equal(fresh.read(favorites), null);

  const copies = [{scope: 'local', value: {favorites: fresh.profile.guestValue(favorites)}}];
  assert.equal((await sync().approveFirstSync(() => copies)).firstSyncRequired, false);
  const result = await sync().run();
  assert.deepEqual(result.firstSyncBackups, copies);
  assert.equal(fresh.read(favorites), catalog(['remote']));
  assert.equal(fresh.profile.guestValue(favorites), catalog(['guest']));
  await existing.sync().run();
  assert.equal(existing.read(theme), appearance('light'));
});

test('first sync with matching local data downloads automatically', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const existing = device(server);
  existing.store(favorites, catalog(['same']));
  await existing.sync().run();
  const fresh = device(server);
  fresh.raw.setItem(favorites, catalog(['same']));
  const result = await fresh.sync(undefined, {reviewFirstSync: true}).run();
  assert.equal(result.firstSyncRequired, false);
  assert.equal(fresh.read(favorites), catalog(['same']));
  assert.equal(fresh.profile.guestValue(favorites), catalog(['same']));
});

test('two devices pull fresh data, exchange disjoint edit and deletion, and isolate another account', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server), phone = device(server), guest = device(server, other);
  pc.store(favorites, catalog(['relojes']));
  pc.store(theme, appearance('dark'));
  assert.equal((await pc.sync().run()).pending, 0);
  assert.equal((await phone.sync().run()).conflicts.length, 0);
  assert.equal(phone.read(favorites), catalog(['relojes']));
  assert.equal(guest.read(favorites), null);
  await guest.sync().run();
  assert.equal(guest.read(favorites), null);
  phone.reopen();
  phone.store(theme, appearance('light'));
  pc.remove(favorites);
  await pc.sync().run();
  await phone.sync().run();
  assert.equal(phone.read(favorites), null);
  await pc.sync().run();
  assert.equal(pc.read(theme), appearance('light'));
  const fresh = device(server);
  fresh.store(favorites, catalog(['old']));
  assert.equal((await fresh.sync().run()).conflicts[0].remote.value, null);
  assert.equal(fresh.read(favorites), catalog(['old']));
});

test('same-section edits and delete-vs-edit persist across reload; each choice keeps a recovery copy', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server), phone = device(server);
  pc.store(favorites, catalog(['original']));
  await pc.sync().run();
  await phone.sync().run();
  phone.reopen();
  pc.store(favorites, catalog(['pc']));
  phone.store(favorites, catalog(['phone offline']));
  await pc.sync().run();
  const conflict = (await phone.sync().run()).conflicts[0];
  assert.equal(conflict.remote.value, catalog(['pc']));
  assert.equal(phone.read(favorites), catalog(['phone offline']));
  phone.reopen();
  const sync = phone.sync();
  const saved = await sync.resolve((await sync.status()).conflicts[0], 'local');
  assert.equal(saved.saved[0].server, catalog(['pc']));
  await sync.run();
  await pc.sync().run();
  assert.equal(pc.read(favorites), catalog(['phone offline']));
  pc.reopen();
  pc.remove(favorites);
  phone.store(favorites, catalog(['phone again']));
  await pc.sync().run();
  const deletionConflict = (await sync.run()).conflicts[0];
  assert.equal(deletionConflict.remote.value, null);
  const chosen = await sync.resolve(deletionConflict, 'remote');
  assert.equal(phone.read(favorites), null);
  assert.equal(chosen.saved[0].device, catalog(['phone again']));
  assert.equal(chosen.pending, 0);
});

test('an edit made while a write is in flight survives delayed acknowledgements', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server);
  pc.store(favorites, catalog(['first']));
  let editDuringSend = true;
  const sync = pc.sync(async input => {
    const reply = server.sync(user.id, input);
    if (input.changes.length && editDuringSend) {
      editDuringSend = false;
      pc.store(favorites, catalog(['second']));
    }
    return reply;
  });
  assert.equal((await sync.run()).pending, 0);
  assert.equal(pc.read(favorites), catalog(['second']));
  const phone = device(server);
  await phone.sync().run();
  assert.equal(phone.read(favorites), catalog(['second']));
});

test('request failure keeps changes for retry, including when a server acknowledgement was lost', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server);
  pc.store(theme, appearance('auto'));
  const sync = pc.sync(async input => {
    const reply = server.sync(user.id, input);
    if (input.changes.length) throw new Error('offline after commit');
    return reply;
  });
  await assert.rejects(sync.run(), /offline/);
  assert.equal((await sync.status()).pending, 1);
  assert.equal((await pc.sync().run()).pending, 0);
  assert.equal(server.sync(user.id, {version: 1, cursor: 0, changes: []}).updates.length, 1);
});

test('a later offline edit follows a write that was saved before the connection dropped', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server);
  pc.store(theme, appearance('dark'));
  await assert.rejects(pc.sync(async input => {
    const reply = server.sync(user.id, input);
    if (input.changes.length) throw new Error('lost acknowledgement');
    return reply;
  }).run(), /lost acknowledgement/);
  pc.store(theme, appearance('light'));
  pc.reopen();
  const result = await pc.sync().run();
  assert.equal(result.conflicts.length, 0);
  assert.equal(result.pending, 0);
  const phone = device(server);
  await phone.sync().run();
  assert.equal(phone.read(theme), appearance('light'));
});

test('stale conflict selection is rejected and an obsolete browser view cannot overwrite a received value', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server), phone = device(server);
  pc.store(theme, appearance('dark'));
  phone.store(theme, appearance('light'));
  await pc.sync().run();
  const engine = phone.sync();
  const preview = (await engine.run()).conflicts[0];
  phone.store(theme, appearance('auto'));
  await assert.rejects(engine.resolve(preview, 'remote'), /datos han cambiado/);
  await engine.resolve((await engine.status()).conflicts[0], 'remote');
  assert.throws(() => phone.store(theme, appearance('auto')), /Actualiza la vista/);
  phone.reopen();
  assert.equal(phone.read(theme), appearance('dark'));
});

test('profile switch while a request is in flight leaves both browser profiles untouched', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  const pc = device(server);
  server.sync(user.id, {version: 1, cursor: 0, changes: [{id: theme, baseRevision: 0, value: appearance('dark')}]});
  const engine = pc.sync(async input => {
    const reply = server.sync(user.id, input);
    pc.profile.select(other);
    return reply;
  });
  await assert.rejects(engine.run(), /cuenta ha cambiado/);
  pc.reopen();
  assert.equal(pc.profile.id, other.id);
  assert.equal(pc.read(theme), null);
});

test('history paging adopts only the latest value and rejects invalid response shapes before applying', async t => {
  const server = openOdinStore(':memory:');
  t.after(() => server.close());
  let revision = 0;
  for (let i = 0; i < 104; i++) {
    const result = server.sync(user.id, {version: 1, cursor: revision, changes: [
      {id: favorites, baseRevision: revision, value: catalog(['favorites-' + i])},
    ]});
    revision = result.accepted[0].revision;
  }
  const phone = device(server);
  let page = 0;
  const sync = phone.sync(async input => {
    page++;
    if (page === 2) assert.equal(phone.read(favorites), null);
    return server.sync(user.id, input);
  });
  await sync.run();
  assert.equal(page, 2);
  assert.equal(phone.read(favorites), catalog(['favorites-103']));
  const invalid = device(server);
  await assert.rejects(invalid.sync(async () => ({
    version: 1, cursor: 1, more: false, deferred: false, accepted: [], conflicts: [],
    updates: [{id: theme, value: '{"mode":"unsafe"}', revision: 1}],
  })).run(), /incompatibles/);
  assert.equal(invalid.read(theme), null);
});

test('runtime clocks and delivery flags stay on their device', () => {
  const timer = 'odin-timer-v1';
  const live = JSON.stringify({timer: {running: true, endAt: 123, remaining: 1000, duration: 60000}, stopwatch: {running: true, startedAt: 9}, settings: {soundEnabled: true}});
  const preferences = sharedValue(timer, live);
  assert.deepEqual(JSON.parse(preferences), {preferredDuration: 60000, settings: {soundEnabled: true}});
  assert.equal(JSON.parse(deviceValue(timer, preferences, null)).timer.running, undefined);
  const applied = JSON.parse(deviceValue(timer, JSON.stringify({preferredDuration: 120000, settings: {soundEnabled: false}}), live));
  assert.equal(applied.timer.endAt, 123);
  assert.equal(applied.stopwatch.running, true);
  assert.equal(applied.preferredDuration, 120000);
  assert.equal(sharedValue(timer, deviceValue(timer, null, live)), null);
  const alarms = 'odin-alarms-v1', countdowns = 'odin-countdowns-v1';
  const alarm = {id: 'alarm-1', label: 'Alarma', time: '10:00', days: [2], enabled: true, nextAt: 42, notifiedAt: 20};
  const sharedAlarm = sharedValue(alarms, JSON.stringify({alarms: [alarm]}));
  assert.equal(JSON.parse(deviceValue(alarms, sharedAlarm, null)).alarms[0].enabled, false);
  assert.equal(JSON.parse(deviceValue(alarms, sharedAlarm, JSON.stringify({alarms: [alarm]}))).alarms[0].nextAt, 42);
  assert.equal(sharedValue(countdowns, '{"personal":[],"settings":{"soundEnabled":true},"notifiedDefaults":{"x":1}}'), null);
  const countdown = sharedValue(countdowns, '{"personal":[],"settings":{"soundEnabled":true,"soundChoice":"digital"},"notifiedDefaults":{"x":1}}');
  assert.equal(JSON.parse(deviceValue(countdowns, countdown, null)).settings.soundEnabled, false);
  assert.equal(JSON.parse(countdown).notifiedDefaults, undefined);
});

test('sync HTTP transport uses the active account and does not send an anonymous request', async () => {
  await assert.rejects(accountRequest('sync', {data: {}}), /Inicia sesión/);
  await accountRequest('sync', {data: {version: 1, cursor: 0, changes: []}, user, fetcher: async (url, options) => {
    assert.equal(url, '/api/odin/sync');
    assert.equal(options.headers['X-ODIN-Account'], user.id);
    assert.equal(options.credentials, 'same-origin');
    return Response.json({});
  }});
});
