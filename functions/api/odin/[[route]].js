const publicOrigin = 'https://odin.santiagosanz.info';
const routes = new Map([['health','GET'], ['session','GET'], ['login','POST'], ['logout','POST'], ['sync','POST']]);
const unavailable = (status, error) => Response.json({error}, {status, headers: {'Cache-Control': 'no-store'}});
const MAX_BYTES = 1_000_000;

function upstreamUnavailable(route, reason) {
  console.warn('odin_sync_unavailable', {route, reason});
  return unavailable(503, 'unavailable');
}

async function boundedBody(stream) {
  if (!stream) return new Uint8Array();
  const reader = stream.getReader(), chunks = [];
  let length = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) { await reader.cancel(); throw {status: 413}; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

export async function forwardOdin(request, env, fetcher = fetch) {
  const incoming = new URL(request.url), route = incoming.pathname.slice('/api/odin/'.length);
  if (!incoming.pathname.startsWith('/api/odin/') || routes.get(route) !== request.method) return unavailable(404, 'route');
  if (incoming.origin !== publicOrigin || (request.method === 'POST' && request.headers.get('Origin') !== publicOrigin)) return unavailable(403, 'origin');
  if (!env.ODIN_SYNC_ORIGIN || !env.ODIN_ACCESS_ID || !env.ODIN_ACCESS_SECRET) return upstreamUnavailable(route, 'missing_configuration');
  try {
    const base = new URL(env.ODIN_SYNC_ORIGIN);
    if (base.protocol !== 'https:' || base.origin === publicOrigin || base.username || base.password ||
        base.pathname !== '/' || base.search || base.hash) return upstreamUnavailable(route, 'invalid_origin');
    const headers = new Headers({'CF-Access-Client-Id': env.ODIN_ACCESS_ID, 'CF-Access-Client-Secret': env.ODIN_ACCESS_SECRET});
    const token = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-odin=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
    if (token) headers.set('Cookie', '__Host-odin=' + token);
    if (['sync', 'logout'].includes(route)) {
      const owner = request.headers.get('X-ODIN-Account');
      if (!token || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(owner ?? '')) return unavailable(401, 'session');
      headers.set('X-ODIN-Account', owner);
    }
    if (request.method === 'POST') {
      if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return unavailable(415, 'content');
      headers.set('Origin', publicOrigin); headers.set('Content-Type', 'application/json');
    }
    const body = request.method === 'POST' ? await boundedBody(request.body) : undefined;
    const upstream = await fetcher(new URL(incoming.pathname, base), {method: request.method, headers, body,
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15_000)});
    if (upstream.status >= 300 && upstream.status < 400) return upstreamUnavailable(route, upstream.status);
    if (!upstream.headers.get('Content-Type')?.includes('application/json')) return upstreamUnavailable(route, upstream.status);
    const responseHeaders = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    // Rebuild cookies, never relay arbitrary attributes or cookies from the upstream.
    if (['login', 'logout'].includes(route)) {
      const cookie = upstream.headers.get('Set-Cookie')?.match(/(?:^|,\s*)__Host-odin=([A-Za-z0-9_-]{43}|);/);
      if (cookie) responseHeaders.set('Set-Cookie', `__Host-odin=${cookie[1]}; Path=/; Max-Age=${cookie[1] ? 30 * 86400 : 0}; HttpOnly; Secure; SameSite=Strict`);
    }
    if (upstream.status === 429) responseHeaders.set('Retry-After', '900');
    return new Response(await boundedBody(upstream.body), {status: upstream.status, headers: responseHeaders});
  } catch (error) {
    if (error.status === 413) return unavailable(413, 'unavailable');
    return upstreamUnavailable(route, error instanceof TypeError ? 'request_failed' : 'upstream_failed');
  }
}

export function onRequest({request, env}) { return forwardOdin(request, env); }
