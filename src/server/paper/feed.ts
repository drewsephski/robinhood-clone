import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { assets, type Asset } from '../../trading/catalog.ts';
import { micros, ratio, SCALE } from '../../trading/math.ts';
import type { Frame, Quote, Quotes } from '../../trading/types.ts';
import { session, DAY, startOfDay } from './calendar.ts';

const integer = (key: string, base: number, max: number, min = 0) =>
  z.coerce
    .number()
    .int()
    .min(min)
    .max(max)
    .parse(process.env[key] ?? base);
const spread = integer('PAPER_SPREAD_BPS', 4, 500);
const slippage = integer('PAPER_SLIPPAGE_BPS', 1, 500);
const liquidity = integer('PAPER_LIQUIDITY', 500, 1000000, 1) * SCALE;
const always = process.env.PAPER_ALWAYS_OPEN === '1';
export const mode = z
  .enum(['simulated', 'replay', 'alpaca'])
  .parse(process.env.PAPER_MODE ?? 'simulated');
const dayStart = (time: number, crypto: boolean) =>
  crypto ? Math.floor(time / DAY) * DAY : startOfDay(time);
function quote(
  a: Asset,
  time: number,
  last: number,
  old?: Quote,
  continuous = false,
  volume = 1,
): Quote {
  const crypto = !!a.crypto;
  const before = old && old.time >= dayStart(time, crypto) ? old : undefined;
  const half = ratio(last, spread, 20000);
  return {
    last,
    time,
    bid: last - half,
    ask: last + half,
    previous: before?.previous ?? old?.last ?? micros(a.price),
    open: before?.open ?? last,
    high: Math.max(last, before?.high ?? 0),
    low: Math.min(last, before?.low ?? last),
    volume: (before?.volume ?? 0) + volume,
    ...session(time, crypto || continuous),
    stale: false,
  };
}

// Smooth deterministic noise at several resolutions, keyed only by ticker and UTC tick.
function noise(seed: number, t: number) {
  const at = (i: number) => {
    let x = Math.imul(i ^ seed, 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return ((x ^ (x >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const k = Math.floor(t);
  return at(k) + (at(k + 1) - at(k)) * (t - k);
}
export function simulate(time: number, prior?: Frame): Frame {
  time = Math.floor(time / 1000) * 1000;
  if (prior?.source === 'simulated' && prior.time === time) return prior;
  const quotes: Quotes = {};
  for (const [i, a] of assets.entries()) {
    const t = time / 1000,
      seed = (i + 1) * 6571;
    const movement =
      noise(seed, t / 3600) * 0.022 +
      noise(seed, t / 300) * 0.006 +
      noise(seed, t / 22) * 0.002 +
      noise(seed, t) * 0.00045;
    const last = Math.round(micros(a.price) * (1 + movement));
    const prev = prior?.source === 'simulated' ? prior.quotes[a.ticker] : undefined;
    quotes[a.ticker] = quote(a, time, last, prev, always, Math.floor(300 + noise(seed, t) * 250));
  }
  return { source: 'simulated', quotes, time, clock: time, slippage, liquidity };
}

const price = z.number().min(0.01).max(1000000).transform(micros);
const snapshot = z.object({
  latestQuote: z.object({ ap: price, bp: price, t: z.iso.datetime() }),
  latestTrade: z.object({ p: price, t: z.iso.datetime() }),
  dailyBar: z.object({ o: price, h: price, l: price, v: z.number().nonnegative() }),
  prevDailyBar: z.object({ c: price }),
});
async function batch(crypto: boolean) {
  const symbols = assets
    .filter((a) => !!a.crypto === crypto)
    .map((a) => a.ticker + (crypto ? '/USD' : ''));
  const path = crypto ? 'v1beta3/crypto/us/snapshots' : 'v2/stocks/snapshots';
  const url = new URL('https://data.alpaca.markets/' + path);
  url.searchParams.set('symbols', symbols.join(','));
  if (!crypto)
    url.searchParams.set('feed', z.enum(['iex', 'sip']).parse(process.env.PAPER_FEED ?? 'iex'));
  const response = await fetch(url, {
    headers: {
      'APCA-API-KEY-ID': process.env.PAPER_DATA_KEY!,
      'APCA-API-SECRET-KEY': process.env.PAPER_DATA_SECRET!,
    },
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  });
  if (!response.ok) throw Error('Market data HTTP ' + response.status);
  const data = await response.json();
  return crypto ? data.snapshots : data;
}
async function live(time: number, prior?: Frame): Promise<Frame> {
  if (
    process.env.PAPER_DATA_AUTHORIZED !== 'yes' ||
    !process.env.PAPER_DATA_KEY ||
    !process.env.PAPER_DATA_SECRET
  )
    throw Error('Authorized data-only access required');
  const [stocks, crypto] = await Promise.all([batch(false), batch(true)]);
  const quotes: Quotes = {};
  for (const a of assets) {
    const raw = snapshot.safeParse(a.crypto ? crypto[a.ticker + '/USD'] : stocks[a.ticker]);
    const old = prior?.source === 'alpaca' ? prior.quotes[a.ticker] : undefined;
    if (
      !raw.success ||
      raw.data.latestQuote.bp > raw.data.latestQuote.ap ||
      raw.data.dailyBar.l > raw.data.dailyBar.h
    ) {
      if (!old) throw Error('Missing or crossed snapshot for ' + a.ticker);
      quotes[a.ticker] = { ...old, stale: true };
      continue;
    }
    const { latestQuote: q, latestTrade: t, dailyBar: b, prevDailyBar: p } = raw.data;
    const stamp = Date.parse(q.t);
    const stale = Math.abs(time - stamp) > 30000 || Math.abs(time - Date.parse(t.t)) > 30000;
    if (old && (stale || stamp < old.time)) {
      quotes[a.ticker] = { ...old, stale: true };
      continue;
    }
    quotes[a.ticker] = {
      last: t.p,
      bid: q.bp,
      ask: q.ap,
      open: b.o,
      high: b.h,
      low: b.l,
      volume: b.v,
      previous: p.c,
      time: stamp,
      ...session(time, !!a.crypto),
      stale,
    };
  }
  return { source: 'alpaca', time, clock: time, quotes, liquidity, slippage };
}

const row = z.object({
  time: z.number().int().positive(),
  prices: z.record(z.string(), price),
  volumes: z.record(z.string(), z.number().nonnegative()).optional(),
});
export function replay(data: unknown) {
  const rows = z.array(row).min(2).parse(data);
  rows.forEach((r, i) => {
    if ((i && rows[i - 1].time >= r.time) || assets.some((a) => !r.prices[a.ticker]))
      throw Error('Replay needs ascending timestamps and complete prices');
  });
  const indices = new Map(rows.map((r, i) => [r.time, i]));
  return (time: number, prior?: Frame): Frame => {
    const old = prior?.source === 'replay' ? prior : undefined;
    if (old && !indices.has(old.clock))
      throw Error('Replay checkpoint missing. Use a separate database for each tape.');
    const next = rows[old ? indices.get(old.clock)! + 1 : 0];
    if (!next) return { ...old!, time, paused: true };
    const quotes: Quotes = {};
    for (const a of assets)
      quotes[a.ticker] = quote(
        a,
        next.time,
        next.prices[a.ticker],
        old?.quotes[a.ticker],
        false,
        next.volumes?.[a.ticker] ?? 0,
      );
    return { source: 'replay', clock: next.time, time, quotes, liquidity, slippage };
  };
}
export function provider() {
  if (mode === 'replay')
    return replay(JSON.parse(readFileSync(process.env.PAPER_REPLAY_FILE!, 'utf8')));
  return mode === 'alpaca' ? live : simulate;
}

// Do not mutate the publisher's checkpoint or a frame shared by concurrent account tasks.
export function freshness(frame: Frame, now: number): Frame {
  const stale = now - frame.time > 12000 || now < frame.time - 5000 || !!frame.paused;
  const replaying = frame.source === 'replay';
  const regular = session(now, always && frame.source === 'simulated');
  const continuous = session(now, true);
  const quotes: Quotes = {};
  for (const a of assets) {
    const q = frame.quotes[a.ticker];
    const hours = a.crypto ? continuous : regular;
    quotes[a.ticker] = {
      ...q,
      ...(replaying ? {} : hours),
      stale:
        stale ||
        q.stale ||
        (!replaying && hours.openNow && !q.openNow) ||
        (frame.source === 'alpaca' && now - q.time > 30000),
    };
  }
  return { ...frame, clock: replaying ? frame.clock : now, quotes };
}
