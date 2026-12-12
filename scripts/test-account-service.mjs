import assert from 'node:assert/strict';
import {test} from 'node:test';
import {once} from 'node:events';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ACCOUNT_STORAGE_KEYS, captureAccountData, validSyncRequest, validStoredValue} from '../account-data.js';
import {SECTIONS} from '../preview-admin/admin-core.js';
import {createIzarIdentity} from '../services/odin-sync/identity.mjs';
import {createOdinApi} from '../services/odin-sync/api.mjs';
import {openOdinStore} from '../services/odin-sync/store.mjs';
import {forwardOdin} from '../functions/api/odin/[[route]].js';

const alice = '10000000-0000-4000-8000-000000000001';
const bob = '10000000-0000-4000-8000-000000000002';
const origin = 'https://odin.santiagosanz.info';
const key = 'odin-calendar-v1';
const request = (changes = [], cursor = 0) => ({version: 1, cursor, changes});
const edit = (value, baseRevision = 0, id = key) => ({id, value, baseRevision});

test('all backup storage is covered once, without stripping IDs or including secrets and transient alerts', () => {
  assert.deepEqual(new Set(ACCOUNT_STORAGE_KEYS), new Set(SECTIONS.flatMap(section => [section.key, section.sizeKey].filter(Boolean))));
  const raw = '{"vacations":[{"id":"original-id","name":"Verano"}],"view":{"month":7}}';
  const storage = new Map([[key, raw], ['odin-alert-master-v1', '{"private":true}'], ['totp-secret', 'not-for-sync']]);
  const snapshot = captureAccountData({getItem: id => storage.get(id) ?? null});
  assert.equal(snapshot[key], raw);
  assert.equal(Object.keys(snapshot).length, ACCOUNT_STORAGE_KEYS.length);
  assert.equal(Object.hasOwn(snapshot, 'totp-secret'), false);
  assert.equal(Object.hasOwn(snapshot, 'odin-alert-master-v1'), false);
  assert.equal(validStoredValue('odin-calculator-floating-size', 'mini'), true);
  assert.equal(validStoredValue('odin-calculator-floating-size', 'enorme'), false);
  for (const value of ['not json', 'null', '[]', '1']) assert.equal(validStoredValue(key, value), false);
  assert.equal(validSyncRequest(request([edit('{}'), edit('{}')])), false);
  assert.equal(validSyncRequest({...request(), cursor: -1}), false);
  assert.equal(validSyncRequest(request([edit('{}', 0, '__proto__')])), false);
});

test('two devices, independent users, retries, conflicts, deletion and restoration of the own ODIN database', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'odin-sync-'));
  const filename = join(folder, 'odin.sqlite3'), backup = join(folder, 'odin-copy.sqlite3');
  const store = openOdinStore(filename);
  t.after(async () => { store.close(); await rm(folder, {recursive: true, force: true}); });
  const original = JSON.stringify({vacations: [{id: 'same-id', name: 'Verano'}], view: {month: 7}});
  const first = store.sync(alice, request([edit(original)]));
  const revision = first.accepted[0].revision;
  // Lost acknowledgement: same initial request must not add another revision.
  assert.equal(store.sync(alice, request([edit(original)])).accepted[0].revision, revision);
  assert.equal(store.sync(alice, request()).updates[0].value, original);
  assert.deepEqual(store.sync(bob, request()).updates, []);
  store.sync(bob, request([edit('{"owner":"bob"}')]));
  const changed = store.sync(alice, request([edit('{"name":"Edited on PC"}', revision)], first.cursor));
  const stale = store.sync(alice, request([edit('{"name":"Offline phone"}', revision)], first.cursor));
  assert.equal(stale.conflicts.length, 1);
  assert.equal(stale.conflicts[0].value, '{"name":"Edited on PC"}');
  const deleted = store.sync(alice, request([edit(null, changed.accepted[0].revision)], changed.cursor));
  assert.equal(deleted.accepted.length, 1);
  assert.equal(store.sync(alice, request([], changed.cursor)).updates.at(-1).value, null);
  assert.equal(store.sync(alice, request([edit(original, revision)])).conflicts[0].value, null);
  assert.equal(store.sync(bob, request()).updates[0].value, '{"owner":"bob"}');
  assert.throws(() => store.sync(alice, request([edit('{}', 0, 'totp-secret')])), {status: 400});
  assert.throws(() => store.sync('not-an-account', request()), {status: 400});
  await store.backup(backup);
  const restored = openOdinStore(backup);
  try {
    assert.deepEqual(restored.sync(alice, request()), store.sync(alice, request()));
    assert.deepEqual(restored.sync(bob, request()), store.sync(bob, request()));
  } finally { restored.close(); }
  const inspection = new DatabaseSync(backup, {readOnly: true});
  try {
    const tables = inspection.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
    assert.equal(tables.includes('users'), false);
    assert.equal(tables.includes('sessions'), false);
  } finally { inspection.close(); }
});

test('large histories and conflicts are paginated without skipping revisions or returning oversized responses', () => {
  const store = openOdinStore(':memory:');
  try {
    const a = 'odin-alarms-v1', b = 'odin-calculator-v1';
    const large = JSON.stringify({name: 'á'.repeat(300_000)});
    store.sync(alice, request([edit(large, 0, a)]));
    store.sync(alice, request([edit(large, 0, b)]));
    const first = store.sync(alice, request());
    assert.equal(first.updates.length, 1);
    assert.equal(first.more, true);
    const second = store.sync(alice, request([], first.cursor));
    assert.equal(second.updates.length, 1);
    assert.equal(second.more, false);
    assert.notEqual(first.updates[0].id, second.updates[0].id);
    const conflict = store.sync(alice, request([edit('{}', 0, a), edit('{}', 0, b)]));
    assert.equal(conflict.conflicts.length, 1);
    assert.equal(conflict.deferred, true);
    assert.ok(Buffer.byteLength(JSON.stringify(conflict)) < 1_000_000);
  } finally { store.close(); }
});

test('a configuration mistake cannot add ODIN tables to an Izar or GYM database', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'odin-wrong-db-'));
  const filename = join(folder, 'fictional-identity.sqlite3');
  try {
    const identity = new DatabaseSync(filename);
    identity.exec('CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT);');
    identity.prepare('INSERT INTO users VALUES (?,?)').run(alice, 'FICTIONAL');
    identity.close();
    assert.throws(() => openOdinStore(filename), /base exclusiva/);
    const unchanged = new DatabaseSync(filename, {readOnly: true});
    try {
      assert.deepEqual(unchanged.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name), ['users']);
      assert.equal(unchanged.prepare('SELECT username FROM users').get().username, 'FICTIONAL');
    } finally { unchanged.close(); }
  } finally { await rm(folder, {recursive: true, force: true}); }
});

test('Izar identity contract: independent sessions, renamed account, disable/reset/delete revocation and no GYM data calls', async t => {
  // A local identity fixture, never the real Raspberry or a real user's password.
  const users = new Map([['SANTI', {id: alice, username: 'SANTI', enabled: true}], ['OTHER', {id: bob, username: 'OTHER', enabled: true}]]);
  const sessions = new Map(), calls = [];
  const password = 'fictional-test-password';
  const izar = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    calls.push(path);
    assert.ok(['/api/login', '/api/session', '/api/logout'].includes(path));
    assert.equal(req.headers.origin, 'https://gym.santiagosanz.info');
    const token = req.headers.cookie?.split('=')[1];
    let data = ''; for await (const chunk of req) data += chunk;
    const reply = (status, data, headers = {}) => { res.writeHead(status, {'Content-Type': 'application/json', ...headers}); res.end(JSON.stringify(data)); };
    if (path === '/api/login') {
      const body = JSON.parse(data), user = users.get(body.username.toUpperCase());
      if (!user?.enabled || body.password !== password) return reply(401, {error: 'credentials'});
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, user);
      return reply(200, {user: {id: user.id, username: user.username}}, {'Set-Cookie': `__Host-gym=${token}; HttpOnly; Secure; SameSite=Strict; Path=/`});
    }
    if (path === '/api/logout') { sessions.delete(token); return reply(200, {ok: true}); }
    const user = sessions.get(token);
    return user?.enabled ? reply(200, {user: {id: user.id, username: user.username}}) : reply(401, {error: 'session'});
  }).listen(0, '127.0.0.1');
  await once(izar, 'listening');
  const identity = createIzarIdentity({url: 'http://127.0.0.1:' + izar.address().port});
  const store = openOdinStore(':memory:');
  const api = createOdinApi({identity, store}).listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(async () => { await Promise.all([new Promise(resolve => api.close(resolve)), new Promise(resolve => izar.close(resolve))]); store.close(); });
  const base = 'http://127.0.0.1:' + api.address().port + '/api/odin/';
  const post = (route, data, cookie, owner = alice, from = origin) => fetch(base + route, {method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: from, Cookie: cookie ?? '', 'X-ODIN-Account': owner}, body: JSON.stringify(data)});
  const login = async username => {
    const response = await post('login', {username, password});
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Set-Cookie'), /__Host-odin=.*HttpOnly; Secure; SameSite=Strict/);
    return response.headers.get('Set-Cookie').split(';')[0];
  };
  const phone = await login('santi'), pc = await login('SANTI'), other = await login('OTHER');
  assert.notEqual(phone, pc);
  assert.equal((await post('sync', request([edit('{}')]), phone)).status, 200);
  assert.equal((await post('sync', request(), other, alice)).status, 409);
  assert.deepEqual((await (await post('sync', request(), other, bob)).json()).updates, []);
  assert.equal((await post('sync', request(), phone, alice, 'https://evil.example')).status, 403);
  assert.equal((await post('sync', request(), '')).status, 401);
  assert.equal((await post('sync', request([edit('{}', 0, 'totp-secret')]), phone)).status, 400);
  const logout = await post('logout', {}, phone);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await post('sync', request(), phone)).status, 401);
  assert.equal((await post('sync', request(), pc)).status, 200);
  users.get('SANTI').username = 'SANTI2';
  const renamed = await (await fetch(base + 'session', {headers: {Cookie: pc}})).json();
  assert.equal(renamed.user.id, alice);
  assert.equal(renamed.user.username, 'SANTI2');
  // Izar removes central sessions on disable, reset and retirement. ODIN must check every request.
  for (const event of ['disable', 'reset', 'delete']) {
    const active = await login('SANTI');
    assert.equal((await post('sync', request(), active)).status, 200);
    sessions.clear();
    assert.equal((await post('sync', request(), active)).status, 401, event);
  }
  assert.equal((await fetch(base + 'admin')).status, 404);
  assert.equal(calls.includes('/api/sync'), false);
  assert.throws(() => createIzarIdentity({url: 'https://elsewhere.example'}));
});

test('identity outage cannot authorize cached accounts; login attempts are bounded', async t => {
  let logins = 0;
  const identity = {session: async () => { throw new Error('private upstream details'); }, login: async () => { logins++; return null; }};
  const api = createOdinApi({identity, store: {sync() { throw new Error('must never access data'); }}}).listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => new Promise(resolve => api.close(resolve)));
  const base = 'http://127.0.0.1:' + api.address().port + '/api/odin/';
  const outage = await fetch(base + 'session', {headers: {Cookie: '__Host-odin=' + 'A'.repeat(43)}});
  assert.equal(outage.status, 503);
  assert.deepEqual(await outage.json(), {error: 'unavailable'});
  for (let i = 0; i < 9; i++) {
    const result = await fetch(base + 'login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'},
      body: JSON.stringify({username: i % 2 ? 'santi' : 'SANTI', password: 'fictional-test-password'})});
    assert.equal(result.status, i < 8 ? 401 : 429);
  }
  assert.equal(logins, 8);
});

test('Cloudflare forwards only ODIN routes, its own cookie and protected routing headers; fails closed when unconfigured', async () => {
  const token = 'A'.repeat(43), id = alice;
  const env = {ODIN_SYNC_ORIGIN: 'https://odin-origin.example', ODIN_ACCESS_ID: 'test-id', ODIN_ACCESS_SECRET: 'test-secret'};
  const make = (route = 'sync', extra = {}) => new Request(origin + '/api/odin/' + route, {method: 'POST',
    headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: '__Host-odin=' + token + '; __Host-gym=private; other=private', 'X-ODIN-Account': id, ...extra},
    body: JSON.stringify(request())});
  let count = 0;
  const relay = async (url, options) => {
    count++;
    assert.equal(url.origin, env.ODIN_SYNC_ORIGIN);
    assert.equal(options.headers.get('Cookie'), '__Host-odin=' + token);
    assert.equal(options.headers.get('CF-Access-Client-Secret'), env.ODIN_ACCESS_SECRET);
    assert.equal(options.headers.get('X-ODIN-Account'), id);
    assert.equal(options.redirect, 'manual');
    return Response.json({ok: true}, {headers: {'Set-Cookie': 'other=private', 'X-private': 'secret'}});
  };
  const response = await forwardOdin(make(), env, relay);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Set-Cookie'), null);
  assert.equal(response.headers.get('X-private'), null);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal((await forwardOdin(make(), {}, relay)).status, 503);
  assert.equal((await forwardOdin(make('sync', {Origin: 'https://evil.example'}), env, relay)).status, 403);
  assert.equal((await forwardOdin(make('sync', {'X-ODIN-Account': ''}), env, relay)).status, 401);
  assert.equal((await forwardOdin(make('admin'), env, relay)).status, 404);
  assert.equal(count, 1);
  const login = await forwardOdin(make('login'), env, async () => Response.json({user: {id}}, {
    headers: {'Set-Cookie': `__Host-odin=${token}; Domain=evil.example; Path=/unsafe; SameSite=None`},
  }));
  assert.equal(login.headers.get('Set-Cookie'), `__Host-odin=${token}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict`);
  const redirect = await forwardOdin(make(), env, async () => Response.json({}, {
    status: 307, headers: {Location: 'https://other.example/'},
  }));
  assert.equal(redirect.status, 503);
  assert.equal(redirect.headers.get('Location'), null);
  const failed = await forwardOdin(make(), env, async () => { throw new Error('private connection details'); });
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), {error: 'unavailable'});
  const oversized = new Request(origin + '/api/odin/login', {method: 'POST',
    headers: {Origin: origin, 'Content-Type': 'application/json'}, body: 'x'.repeat(1_000_001)});
  assert.equal((await forwardOdin(oversized, env, () => { throw new Error('must not forward'); })).status, 413);
  assert.equal((await forwardOdin(make(), env, async () => new Response('x'.repeat(1_000_001),
    {headers: {'Content-Type': 'application/json'}}))).status, 413);
});
