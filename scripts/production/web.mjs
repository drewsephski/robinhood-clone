import { createServer } from 'node:https';
import { readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createRequestHandler } from 'expo-server/adapter/http';
import { getMigrations } from 'better-auth/db/migration';
import { ConfigurationError } from './config.mjs';
import { health } from './health.mjs';
import { admission, checkRequest, secure, setPeer, staticAssets } from './http.mjs';

export async function serve({ host, port, origin, mode }, client) {
  const dir = process.env.SUMMIT_DATA_DIR;
  if (statSync(dir).mode & 0o077 || !statSync(join(dir, 'summit.sqlite')).isFile())
    throw new ConfigurationError('Use a private migrated auth directory');
  const { auth } = await import('../../src/server/auth.ts');
  const schema = await getMigrations(auth.options);
  if (schema.toBeCreated.length || schema.toBeAdded.length || schema.toBeAddedIndexes.length)
    throw new ConfigurationError('Auth migration required');
  const build = resolve('build/production/server');
  const manifest = JSON.parse(readFileSync(join(build, '_expo/routes.json'), 'utf8'));
  const files = staticAssets(resolve('build/production/client'));
  if (!manifest.assets.js.every((path) => files.has(path)) || manifest.apiRoutes.length < 2)
    throw new ConfigurationError('Incomplete web export');
  const handle = createRequestHandler({ build });
  const check = health(client, mode, globalThis.summitDb);
  const admit = admission();
  let draining = false;
  const server = createServer(
    {
      cert: readFileSync(process.env.TLS_CERT_FILE),
      key: readFileSync(process.env.TLS_KEY_FILE),
      minVersion: 'TLSv1.2',
      handshakeTimeout: 5000,
      headersTimeout: 8000,
      requestTimeout: 12000,
      connectionsCheckingInterval: 1000,
      keepAliveTimeout: 5000,
    },
    async (req, res) => {
      function fail(code) {
        if (res.headersSent) return res.destroy();
        res.writeHead(code, { Connection: 'close' }).end();
      }
      try {
        secure(res);
        if (draining) return fail(503);
        const path = checkRequest(req, origin);
        if (typeof path === 'number') return fail(path);
        const asset = files.get(path);
        if (asset) return asset(req, res);
        const peer = req.socket.remoteAddress;
        if (!peer || !admit(peer)) {
          res.setHeader('Retry-After', '1');
          return fail(429);
        }
        if (['/livez', '/readyz', '/marketz'].includes(path)) {
          const ok = await check(path);
          return res
            .writeHead(ok ? 200 : 503, { 'Content-Type': 'text/plain' })
            .end(ok ? 'ok' : 'unavailable');
        }
        if (path.startsWith('/_expo/') || path.startsWith('/assets/')) return fail(404);
        setPeer(req, peer);
        await handle(req, res, () => fail(500));
      } catch {
        console.error('Request handling failed');
        fail(500);
      }
    },
  );
  server.maxConnections = 1024;
  server.setTimeout(35000);
  server.on('error', (error) => {
    console.error('HTTPS listener failed', error.code);
    process.exit(1);
  });
  server.listen(port, host, () => console.log('HTTPS listener ready'));
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.on(signal, () => {
      if (draining) return;
      draining = true;
      // Existing event streams close within 25 seconds.
      setTimeout(() => server.closeAllConnections(), 30000).unref();
      server.close(async () => {
        await client.end({ timeout: 5 });
        globalThis.summitDb.close();
        process.exit(0);
      });
    });
}
