// Only the Railway HTTPS edge may forward requests to this private beta listener.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { database, settings } from '../../scripts/production/config.mjs';
import { checkRequest, secure, admission } from '../../scripts/production/http.mjs';
import { health } from '../../scripts/production/health.mjs';

if (process.env.SUMMIT_PRIVATE_BETA !== '1' || process.env.SUMMIT_SEED) {
  throw new Error('Private beta mode required. Never expose the initializer.');
}
const { origin, mode, port, host } = settings('api', process.env, { railwayEdge: true });
const db = await database('api');
const { auth } = await import('../../src/server/auth.ts');
const paper = await import('../../src/app/api/paper+api.ts');
const probe = health(db, mode, globalThis.summitDb);
const admit = admission();
const paths = new Set([
  'POST /api/auth/sign-in/email',
  'GET /api/auth/get-session',
  'POST /api/auth/update-user',
  'POST /api/auth/sign-out',
  'GET /api/paper',
  'POST /api/paper',
]);
const server = createServer(
  { requestTimeout: 12000, headersTimeout: 8000, connectionsCheckingInterval: 1000 },
  async (req, res) => {
    const fail = (code) => {
      if (res.headersSent) return res.destroy();
      res.writeHead(code).end();
    };
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      secure(res);
      if (req.method === 'GET' && ['/readyz', '/livez', '/marketz'].includes(req.url)) {
        const ok = await probe(req.url);
        return res.writeHead(ok ? 200 : 503).end(ok ? 'ok' : 'unavailable');
      }
      if (req.headers['x-forwarded-proto'] !== 'https') return fail(403);
      const path = checkRequest(req, origin);
      if (typeof path === 'number') return fail(path);
      if (!paths.has(req.method + ' ' + path)) return fail(404);
      // A single private tester shares a global budget. Never trust forwarded client IPs.
      if (!admit('beta')) return fail(429);
      const headers = new Headers({ 'x-real-ip': '127.0.0.1' });
      for (const key of [
        'content-length',
        'content-type',
        'user-agent',
        'cookie',
        'x-paper-user',
        'origin',
        'sec-fetch-site',
      ]) {
        if (req.headers[key]) headers.set(key, req.headers[key]);
      }
      if (req.method === 'POST') {
        if (headers.get('content-type')?.split(';')[0] !== 'application/json') return fail(415);
        headers.set('origin', origin.origin);
      }
      const request = new Request(new URL(req.url, origin), {
        method: req.method,
        headers,
        signal: controller.signal,
        ...(req.method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
      });
      const response =
        path === '/api/paper' ? await paper[req.method](request) : await auth.handler(request);
      res.statusCode = response.status;
      for (const [key, value] of response.headers)
        if (key !== 'set-cookie') res.setHeader(key, value);
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      if (!response.body) return res.end();
      Readable.fromWeb(response.body)
        .on('error', () => res.destroy())
        .pipe(res);
    } catch {
      if (!controller.signal.aborted) fail(500);
    }
  },
);
server.maxConnections = 128;
server.setTimeout(35000);
server.listen(port, host, () => console.log('Private beta API ready'));
process.on('SIGTERM', () => {
  setTimeout(() => server.closeAllConnections(), 20000).unref();
  server.close(async () => {
    await db.end({ timeout: 3 });
    globalThis.summitDb.close();
    process.exit(0);
  });
});
