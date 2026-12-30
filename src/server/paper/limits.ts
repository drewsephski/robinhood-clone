// Single-process guard for the Expo API. The reverse proxy must also limit
// anonymous connections and request sizes before authentication.
type Bucket = { tokens: number; updated: number; streams: Set<number> };
const buckets = new Map<string, Bucket>();
let serial = 0;

export function admit(owner: string, cost: number, stream = false, now = Date.now()) {
  let b = buckets.get(owner);
  if (!b) {
    if (buckets.size >= 10000) {
      for (const [key, value] of buckets) if (now - value.updated > 60000) buckets.delete(key);
      if (buckets.size >= 10000) return;
    }
    b = { tokens: 60, updated: now, streams: new Set() };
    buckets.set(owner, b);
  }
  b.tokens = Math.min(60, b.tokens + Math.max(0, now - b.updated) / 200);
  b.updated = now;
  if (b.tokens < cost) return;
  b.tokens -= cost;
  if (!stream) return { release: () => {} };
  if (b.streams.size >= 6) return;
  const id = ++serial;
  b.streams.add(id);
  const release = () => {
    b.streams.delete(id);
    clearTimeout(timer);
  };
  const timer = setTimeout(release, 30000);
  timer.unref();
  return { release };
}
