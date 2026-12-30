// A single fixed trading session keeps all mock balances consistent across renders.
export const assets = [
  { ticker: 'LPX', name: 'Louisiana Pacific', price: 95.23, change: -1.28 },
  { ticker: 'BROS', name: 'Dutch Bros', price: 58.46, change: -1.07 },
  { ticker: 'CHGG', name: 'Chegg', price: 3.26, change: 1.56 },
  { ticker: 'BTBT', name: 'Bit Digital', price: 4.04, change: -4.72 },
  { ticker: 'WYNN', name: 'Wynn Resorts', price: 101.28, change: -1.84 },
  { ticker: 'EPAM', name: 'EPAM Systems', price: 191.44, change: 0.78 },
  { ticker: 'XPO', name: 'XPO', price: 149.11, change: -0.96 },
  { ticker: 'GALT', name: 'Galectin Therapeutics', price: 2.52, change: -5.98 },
  { ticker: 'SNAP', name: 'Snap', price: 11.51, change: 0.38 },
  { ticker: 'NVDA', name: 'NVIDIA', price: 184.26, change: 3.52 },
  { ticker: 'AAPL', name: 'Apple', price: 264.12, change: 1.26 },
  { ticker: 'TSLA', name: 'Tesla', price: 421.47, change: -2.18 },
  { ticker: 'AMZN', name: 'Amazon', price: 228.84, change: 0.82 },
  { ticker: 'META', name: 'Meta Platforms', price: 674.88, change: -0.94 },
  { ticker: 'MSFT', name: 'Microsoft', price: 497.84, change: 1.74 },
  { ticker: 'ABUS', name: 'Arbutus Biopharma', price: 3.86, change: -3.5 },
  { ticker: 'VOO', name: 'Vanguard S&P 500 ETF', price: 628.43, change: 0.67 },
  { ticker: 'GOOGL', name: 'Alphabet', price: 278.04, change: 2.61 },
  { ticker: 'AMD', name: 'Advanced Micro Devices', price: 213.83, change: -1.05 },
  { ticker: 'BTC', name: 'Bitcoin', price: 97521.84, change: 2.38, crypto: true },
  { ticker: 'ETH', name: 'Ethereum', price: 3318.67, change: -1.79, crypto: true },
  { ticker: 'SOL', name: 'Solana', price: 158.96, change: 4.21, crypto: true },
];
export type Asset = (typeof assets)[number];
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
export const accounts = {
  Investing: {
    cash: 347812.46,
    positions: { NVDA: 1578352.45, AAPL: 1244809.31, MSFT: 1123018.54, VOO: 990746.86 },
  },
  'Roth IRA': { cash: 8421.15, positions: { VOO: 118038.52, MSFT: 20412.08 } },
  Crypto: { cash: 2340.25, positions: { BTC: 85316.45, ETH: 13228.76, SOL: 4172.05 } },
};
export type Account = keyof typeof accounts;
export function total(account: Account) {
  const { cash, positions } = accounts[account];
  return Math.round((cash + Object.values(positions).reduce((a, b) => a + b, 0)) * 100) / 100;
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (value: number) => usd.format(value);
export const percent = (value: number) => (value >= 0 ? '+' : '') + value.toFixed(2) + '%';
export const periods = ['1D', '1W', '1M', '3M', 'YTD', '1Y', 'ALL'] as const;
export type Period = (typeof periods)[number];
const history = {
  '1D': ['Today', 0, 0],
  '1W': ['Past week', 7, -1.26],
  '1M': ['Past month', 30, 5.38],
  '3M': ['Past 3 months', 90, 11.92],
  YTD: ['Year to date', 363, 23.14],
  '1Y': ['Past year', 365, 24.61],
  ALL: ['All time', 1826, 86.75],
} as const;
export const periodLabel = (period: Period) => history[period][0];

export function sampleLabel(period: Period, index: number, count: number) {
  const fraction = index / (count - 1);
  if (period === '1D') {
    const minutes = 570 + Math.round(fraction * 390);
    return (
      (Math.floor(minutes / 60) % 12 || 12) +
      ':' +
      String(minutes % 60).padStart(2, '0') +
      (minutes >= 720 ? ' PM' : ' AM') +
      ' ET'
    );
  }
  const date = new Date(
    Date.UTC(2026, 11, 30) - Math.round((1 - fraction) * history[period][1]) * 86400000,
  );
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// Derive daily changes from the same quotes used by the holdings list.
function previousClose(item: Account | Asset) {
  if (typeof item !== 'string') return item.price / (1 + item.change / 100);
  const { cash, positions } = accounts[item];
  return Object.entries(positions).reduce((sum, [symbol, value]) => {
    const asset = assets.find((a) => a.ticker === symbol);
    if (!asset) throw new Error('Missing mock quote for ' + symbol);
    return sum + value / (1 + asset.change / 100);
  }, cash);
}

// Interpolate between intraday turning points with deterministic, tapered variation.
export function series(item: Account | Asset, period: Period, count = 181) {
  const stock = typeof item !== 'string';
  const close = stock ? item.price : total(item);
  const key = stock ? item.ticker : item;
  const id = [...key].reduce((n, c) => n + c.charCodeAt(0), 0);
  const move = history[period][2] * (key === 'Investing' ? 1 : 0.4 + (id % 12) / 10);
  const start = period === '1D' ? previousClose(item) : close / (1 + move / 100);
  const seed = id + periods.indexOf(period) * 37;
  const turningPoints = [
    0, 0.18, 0.08, 0.27, 0.24, 0.5, 0.47, 0.58, 0.41, 0.34, 0.15, 0.26, 0.23, 0.52, 0.56, 0.48, 0.8,
    0.73, 0.94, 0.88, 1,
  ];
  const points = turningPoints.map((v, i) =>
    i === 0 || i === 20 || (item === 'Investing' && period === '1D')
      ? v
      : i / 20 + Math.sin(seed * i * 1.7) * 0.19 + Math.sin(i * seed * 0.02) * 0.09,
  );
  return Array.from({ length: count }, (_, i) => {
    const x = i / (count - 1);
    const k = Math.min(19, Math.floor(x * 20));
    const noise =
      (Math.sin(i * seed * 0.31) * 0.032 +
        Math.sin(i * seed * 0.114) * 0.04 +
        Math.cos(i * seed) * 0.018) *
      Math.min(1, i, count - 1 - i);
    const step = points[k] + (points[k + 1] - points[k]) * (x * 20 - k) + noise;
    return Math.round((start + (close - start) * step) * 100) / 100;
  });
}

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
