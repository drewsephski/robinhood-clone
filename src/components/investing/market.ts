import type { Period } from '../../trading/catalog.ts';
export * from '../../trading/catalog.ts';
export const defaultSymbols = [
  'LPX',
  'BROS',
  'CHGG',
  'BTBT',
  'WYNN',
  'EPAM',
  'XPO',
  'GALT',
  'SNAP',
  'NVDA',
  'AAPL',
  'TSLA',
  'AMZN',
  'META',
  'BTC',
  'ABUS',
];
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (value: number) => usd.format(value);
export const percent = (value: number) => (value >= 0 ? '+' : '') + value.toFixed(2) + '%';
const labels: Record<Period, string> = {
  '1D': 'Today',
  '1W': 'Past week',
  '1M': 'Past month',
  '3M': 'Past 3 months',
  YTD: 'Year to date',
  '1Y': 'Past year',
  ALL: 'All time',
};
export const periodLabel = (period: Period) => labels[period];

export function plot(values: number[], width: number, height: number, pad: number) {
  const low = Math.min(...values),
    span = Math.max(...values) - low;
  const points = values.map((v, i) => ({
    x: (i / (values.length - 1)) * width,
    y: span ? pad + (1 - (v - low) / span) * (height - 2 * pad) : height / 2,
  }));
  return {
    points,
    path: points
      .map(({ x, y }, i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2))
      .join(' '),
  };
}
