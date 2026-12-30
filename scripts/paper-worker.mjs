import { setTimeout as sleep } from 'node:timers/promises';
import { client } from '../src/server/paper/db.ts';
import { mode, provider } from '../src/server/paper/feed.ts';
import { publish, work } from '../src/server/paper/worker.ts';
const feed = provider();
const lease = await client.reserve();
const [{ locked }] = await lease`select pg_try_advisory_lock(743202) as locked`;
if (!locked)
  throw Object.assign(Error('A market worker is already running'), {
    code: 'WORKER_ALREADY_RUNNING',
  });
const shutdown = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    shutdown.abort();
  });
let prior = (await lease`select frame from market_frame`)[0]?.frame;
const delay =
  mode === 'alpaca'
    ? 3000
    : mode === 'replay'
      ? Number(process.env.PAPER_REPLAY_INTERVAL_MS ?? 1000)
      : 1000;
if (!Number.isInteger(delay) || delay < 250 || delay > 10000)
  throw Error('Replay interval must be 250–10000 ms.');
if (prior && prior.source !== mode) throw Error('Use a separate database for each feed');
let backoff = delay;
// Complete a published tick before advancing a tape. Each ticket stores its last fill tick.
let retry = !!prior;
console.log('Paper market running', mode);
try {
  while (!shutdown.signal.aborted) {
    const start = Date.now();
    await lease`select 1`;
    try {
      if (!retry) {
        const frame = await feed(start, prior);
        await publish(frame, prior);
        prior = frame;
      }
      retry = true;
      // Replay time is frozen during downtime. Never revive a stale real-time quote.
      await work(mode === 'replay' ? { ...prior, time: start } : prior);
      if (process.env.PAPER_RUNTIME === 'worker') {
        await lease`insert into paper_worker_status(id,completed_at,frame_time,source)
          values(1,clock_timestamp(),${prior.time},${mode})
          on conflict(id) do update set completed_at=excluded.completed_at,
          frame_time=excluded.frame_time,source=excluded.source`;
      }
      retry = false;
      backoff = delay;
    } catch (e) {
      console.error('Market paused', e instanceof Error ? e.name : 'feed error');
      // Expiration and reservation release must continue through provider outages.
      if (!retry && prior && mode !== 'replay') {
        await work({ ...prior, paused: true }).catch(() => console.error('Expiry pass failed'));
      }
      // A broken account must not freeze unrelated simulated/live accounts.
      if (mode !== 'replay') retry = false;
      backoff = Math.min(60000, backoff * 2);
    }
    await sleep(Math.max(100, backoff - (Date.now() - start)), undefined, {
      signal: shutdown.signal,
    }).catch((error) => {
      if (error.name !== 'AbortError') throw error;
    });
  }
} finally {
  lease.release();
  await client.end();
}
