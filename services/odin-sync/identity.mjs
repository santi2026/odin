// Reuse Izar's existing identity endpoints. Never call GYM's data/sync endpoint.
// Each ODIN login creates its own session; Izar remains the authority for revocation.
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const validToken = value => typeof value === 'string' && tokenPattern.test(value);
const validUser = user => user && typeof user.id === 'string' &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) &&
  typeof user.username === 'string' && /^[a-z0-9][a-z0-9._-]{2,31}$/i.test(user.username);

export function createIzarIdentity({url = 'http://127.0.0.1:8771', origin = 'https://gym.santiagosanz.info', fetcher = fetch} = {}) {
  const base = new URL(url);
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash) throw new Error('Izar debe ser un servicio local en 127.0.0.1.');

  async function request(route, token, data) {
    const headers = {'Content-Type': 'application/json', Origin: origin};
    if (validToken(token)) headers.Cookie = '__Host-gym=' + token;
    const result = await fetcher(new URL('/api/' + route, base), {
      method: data === undefined ? 'GET' : 'POST', headers,
      body: data === undefined ? undefined : JSON.stringify(data),
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    if (result.status === 401) return null;
    if (result.status === 429) throw Object.assign(new Error('identity rate'), {status: 429});
    if (!result.ok || !result.headers.get('Content-Type')?.includes('application/json')) throw new Error('identity unavailable');
    const body = await result.json();
    return {body, cookie: result.headers.get('Set-Cookie')};
  }
  return {
    async login(username, password) {
      const result = await request('login', null, {username, password});
      if (!result) return null;
      const token = result.cookie?.match(/(?:^|,\s*)__Host-gym=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
      if (!validUser(result.body.user) || !validToken(token)) throw new Error('identity response');
      return {token, user: result.body.user};
    },
    async session(token) {
      if (!validToken(token)) return null;
      const result = await request('session', token);
      if (!result) return null;
      if (!validUser(result.body.user)) throw new Error('identity response');
      return result.body.user;
    },
    async logout(token) {
      if (validToken(token)) await request('logout', token, {});
    },
  };
}
