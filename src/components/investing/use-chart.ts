import { useEffect, useState } from 'react';
import type { Point, Candle } from '../../trading/types';
import type { PortfolioStore } from './use-portfolio';
import type { Period } from './market';

type Sample = {
  time: number;
  value: number;
  flow: number;
  performance: number;
  benchmark: number;
  bar?: Candle;
};
const stockPoint = (bar: Candle): Sample => ({
  time: bar.time,
  value: bar.close / 1e6,
  flow: 0,
  performance: bar.close,
  benchmark: 0,
  bar,
});

export function useChart(store: PortfolioStore, range: Period, symbol?: string) {
  const { book, query, balance, market } = store;
  const frame = market!;
  const now = symbol ? frame.clock : frame.time;
  const minute = Math.floor(now / 60000);
  const [history, setHistory] = useState<{ key: string; points: Sample[]; error?: string }>();
  // Never compare a post-transfer balance to a pre-transfer chart while reloading.
  const key = range + (symbol ?? book.account + ':' + book.capital);
  const revision = symbol ? 0 : book.revision;
  const q = symbol ? frame.quotes[symbol] : undefined;
  useEffect(() => {
    let active = true;
    const url = 'range=' + range + (symbol ? '&symbol=' + symbol : '');
    const load = symbol
      ? query<Candle[]>(url).then((rows) => rows.map(stockPoint))
      : query<Point[]>(url).then((rows) =>
          rows.map((p) => ({ ...p, value: p.value / 100, flow: p.flow / 100 })),
        );
    load
      .then((points) => {
        if (active) setHistory({ key, points });
      })
      .catch(() => {
        if (active)
          setHistory({ key, points: [], error: 'History unavailable. Showing the latest value.' });
      });
    return () => {
      active = false;
    };
  }, [query, key, range, minute, symbol, revision]);
  const points = history?.key === key ? history.points.slice() : [];
  const prev = points.at(-1);
  const price = q?.last ?? 0;
  if (q) {
    const openBar =
      prev?.bar && Math.floor(prev.time / 60000) === minute ? points.pop()?.bar : undefined;
    const old = q.bar ?? openBar;
    points.push(
      stockPoint({
        time: now,
        close: price,
        open: old?.open ?? price,
        high: Math.max(old?.high ?? price, price),
        low: Math.min(old?.low ?? price, price),
        volume: old?.volume ?? 0,
      }),
    );
  } else {
    if (prev && range === '1D' && points.length < 90) {
      for (const tick of store.ticks) {
        if (tick.time > prev.time && tick.time < now)
          points.push({
            ...tick,
            flow: prev.flow,
            performance: prev.value
              ? (prev.performance * tick.value) / prev.value
              : prev.performance,
          });
      }
    }
    const value = balance / 100;
    points.push({
      time: Math.max(now, prev?.time ?? now),
      value,
      benchmark: frame.quotes.VOO.last,
      flow: prev?.flow ?? 0,
      performance: prev?.value ? (prev.performance * value) / prev.value : (prev?.performance ?? 1),
    });
  }
  if (points.length === 1) points.unshift(points[0]);
  return { points, error: history?.key === key ? history.error : 'Loading history…', quote: q };
}
