import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createIzarIdentity, validToken} from './identity.mjs';
import {openOdinStore} from './store.mjs';
import {MAX_BATCH_BYTES} from '../../account-data.js';

const root = '/api/odin/';
const routes = new Map([['health','GET'], ['session','GET'], ['login','POST'], ['logout','POST'], ['sync','POST']]);
const cookie = (token, age) => `__Host-odin=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw {status: 415};
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    bytes += chunk.length;
    if (bytes > MAX_BATCH_BYTES) { req.resume(); throw {status: 413}; }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw {status: 400}; }
}

export function createOdinApi({identity, store, origin = 'https://odin.santiagosanz.info', now = Date.now}) {
  let loginInFlight = 0, limitUntil = 0, attempts = 0;
  const failures = new Map();
  return http.createServer({requestTimeout: 20_000, headersTimeout: 10_000}, async (req, res) => {
    const send = (status, data, extra = {}) => {
      res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', ...extra});
      res.end(JSON.stringify(data));
    };
    try {
      const path = new URL(req.url, 'http://127.0.0.1').pathname;
      const route = path.startsWith(root) ? path.slice(root.length) : '';
      if (routes.get(route) !== req.method) return send(404, {error: 'route'});
      if (route === 'health') return send(200, {ok: true, service: 'odin-sync', version: 1});
      if (req.method === 'POST' && req.headers.origin !== origin) return send(403, {error: 'origin'});
      const token = req.headers.cookie?.match(/(?:^|; *)__Host-odin=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
      if (route === 'session') {
        const user = await identity.session(token);
        return send(user ? 200 : 401, user ? {user} : {error: 'session'});
      }
      const input = await readBody(req);
      if (route === 'login') {
        if (typeof input?.username !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,31}$/i.test(input.username) ||
            typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128) {
          return send(401, {error: 'credentials'});
        }
        if (limitUntil <= now()) { limitUntil = now() + 900_000; attempts = 0; failures.clear(); }
        const name = input.username.toUpperCase();
        if (attempts >= 40 || (failures.get(name) ?? 0) >= 8 || loginInFlight >= 2) {
          return send(429, {error: 'rate'}, {'Retry-After': '900'});
        }
        attempts++; failures.set(name, (failures.get(name) ?? 0) + 1); loginInFlight++;
        try {
          const result = await identity.login(input.username, input.password);
          if (!result || !validToken(result.token)) return send(401, {error: 'credentials'});
          failures.delete(name);
          return send(200, {user: result.user}, {'Set-Cookie': cookie(result.token, 30 * 86400)});
        } finally { loginInFlight--; }
      }
      const user = await identity.session(token);
      if (!user) return send(401, {error: 'session'});
      if (req.headers['x-odin-account'] !== user.id) return send(409, {error: 'account'});
      if (route === 'logout') {
        await identity.logout(token);
        return send(200, {ok: true}, {'Set-Cookie': cookie('', 0)});
      }
      return send(200, store.sync(user.id, input));
    } catch (error) {
      const status = [400, 413, 415, 429, 507].includes(error.status) ? error.status : 503;
      send(status, {error: status === 507 ? 'quota' : status === 503 ? 'unavailable' : 'request'},
        status === 429 ? {'Retry-After': '900'} : {});
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ODIN_DB) throw new Error('Configura ODIN_DB con la base propia de ODÍN.');
  const store = openOdinStore(process.env.ODIN_DB);
  const identity = createIzarIdentity({url: process.env.IZAR_IDENTITY_URL, origin: process.env.IZAR_IDENTITY_ORIGIN});
  const server = createOdinApi({identity, store, origin: process.env.ODIN_ORIGIN});
  server.listen(Number(process.env.ODIN_PORT || 8773), '127.0.0.1', () => console.log('ODIN_SYNC_READY'));
  const stop = () => server.close(() => { store.close(); process.exit(0); });
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
