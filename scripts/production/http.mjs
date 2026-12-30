import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';

// SDK 58 emits exactly this inline hydration bootstrap. Keep arbitrary inline
// scripts blocked. React Native Web uses dynamic style attributes.
const bootstrap = createHash('sha256')
  .update('globalThis.__EXPO_ROUTER_HYDRATE__=true;')
  .digest('base64');
const policies = {
  'Content-Security-Policy':
    "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; " +
    "img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
    `script-src 'self' 'sha256-${bootstrap}'`,
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cache-Control': 'private, no-store',
};

export function secure(res) {
  for (const [header, value] of Object.entries(policies)) res.setHeader(header, value);
}

const types = new Map(
  Object.entries({
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
  }),
);

// Only serve known client artifacts. No filesystem paths derived from requests.
export function staticAssets(dir) {
  const files = new Map();
  for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const type = types.get(extname(file.name));
    if (!file.isFile() || !type) continue;
    const path = join(file.parentPath, file.name);
    const data = readFileSync(path);
    const zipped = type.startsWith('text/') ? gzipSync(data) : null;
    files.set(path.slice(dir.length), (req, res) => {
      const gzip = zipped && /(?:^|,\s*)gzip(?:,|$)/i.test(req.headers['accept-encoding'] ?? '');
      const body = gzip ? zipped : data;
      res.setHeader('Content-Type', type);
      res.setHeader('Content-Length', body.length);
      res.setHeader(
        'Cache-Control',
        /[a-f0-9]{32}\./.test(file.name)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300',
      );
      if (zipped) res.setHeader('Vary', 'Accept-Encoding');
      if (gzip) res.setHeader('Content-Encoding', 'gzip');
      res.end(req.method === 'HEAD' ? undefined : body);
    });
  }
  return files;
}

// Budget by direct TLS peer before rendering or consulting SQLite. Only the
// direct listener is supported. Client-provided forwarding headers are removed.
export function admission() {
  const peers = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of peers) if (now - entry.time >= 60000) peers.delete(ip);
  }, 30000);
  cleanup.unref();
  return (peer, now = Date.now()) => {
    let entry = peers.get(peer);
    if (!entry) {
      if (peers.size >= 10000) return false;
      entry = { time: now, tokens: 120 };
      peers.set(peer, entry);
    }
    entry.tokens = Math.min(120, entry.tokens + Math.max(0, now - entry.time) / 100);
    entry.time = now;
    if (entry.tokens < 1) return false;
    entry.tokens--;
    return true;
  };
}

export function checkRequest(req, origin) {
  const h = req.headers;
  if (h.host !== origin.host) return 421;
  if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) return 400;
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return 405;
  if (h['transfer-encoding']) return 411;
  const size = Number(h['content-length'] ?? 0);
  if (req.method !== 'POST' && size !== 0) return 400;
  if (size > 65536) return 413;
  const url = URL.parse(req.url, origin);
  if (!url || url.origin !== origin.origin || url.pathname.includes('%')) return 400;
  const path = url.pathname;
  if (req.method === 'POST' && !path.startsWith('/api/')) return 405;
  if (path.startsWith('/api/')) {
    if (h['sec-fetch-site'] === 'cross-site' || (h.origin && h.origin !== origin.origin))
      return 403;
    if (path === '/api/paper' && size > 24000) return 413;
  }
  return path;
}

export function setPeer(req, ip) {
  // Expo reads rawHeaders, not just the normalized Node headers.
  const raw = [];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const key = req.rawHeaders[i].toLowerCase();
    if (key === 'forwarded' || key === 'x-real-ip' || key.startsWith('x-forwarded-')) {
      delete req.headers[key];
      continue;
    }
    raw.push(req.rawHeaders[i], req.rawHeaders[i + 1]);
  }
  req.rawHeaders = [...raw, 'X-Real-IP', ip];
  req.headers['x-real-ip'] = ip;
}
