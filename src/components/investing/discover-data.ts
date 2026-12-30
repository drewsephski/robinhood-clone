import { assets, type Asset } from './market.ts';
import { marketBrief } from './stock-data.ts';

function byTicker(ticker: string) {
  const asset = assets.find((item) => item.ticker === ticker);
  if (!asset) throw new Error('Unknown discovery symbol ' + ticker);
  return asset;
}

// Popularity is a curated snapshot, independent of the day's price rankings.
export const trending = [
  'NVDA',
  'TSLA',
  'AAPL',
  'AMZN',
  'MSFT',
  'META',
  'GOOGL',
  'AMD',
  'SNAP',
  'BROS',
].map(byTicker);
const stocks = assets.filter((asset) => !asset.crypto && asset.ticker !== 'VOO');
export const categories = [
  {
    name: 'Technology',
    items: ['NVDA', 'AAPL', 'MSFT', 'AMD', 'GOOGL', 'META', 'EPAM', 'SNAP', 'CHGG'].map(byTicker),
  },
  { name: 'Crypto', items: assets.filter((asset) => asset.crypto) },
  { name: 'ETFs', items: [byTicker('VOO')] },
  { name: 'Consumer', items: ['TSLA', 'AMZN', 'BROS', 'WYNN'].map(byTicker) },
  { name: 'Healthcare', items: ['ABUS', 'GALT'].map(byTicker) },
  { name: 'Industrials', items: ['XPO', 'LPX'].map(byTicker) },
  { name: 'AI & data', items: ['NVDA', 'AMD', 'BTBT', 'MSFT', 'GOOGL'].map(byTicker) },
  { name: 'All stocks', items: stocks },
] as const;

export const moverFilters = ['All', 'Gainers', 'Losers'] as const;
export type MoverFilter = (typeof moverFilters)[number];

export function movers(filter: MoverFilter, live: (a: Asset) => Asset = (a) => a) {
  return stocks
    .map(live)
    .filter(({ change }) => filter === 'All' || (filter === 'Gainers' ? change > 0 : change < 0))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

const featured = ['NVDA', 'BTC', 'TSLA', 'MSFT', 'VOO', 'AMZN'].map(byTicker);
const news = [...featured, ...assets.filter((a) => !featured.includes(a))].map((asset) => ({
  ...marketBrief(asset),
  asset,
}));
export type Story = (typeof news)[number];
export const headlines = news.slice(0, featured.length);

export function searchNews(input: string, matches: Asset[]) {
  const q = normalize(input);
  return news.filter(
    (item) => matches.includes(item.asset) || item.headline.toLowerCase().includes(q),
  );
}

const normalize = (s: string) => s.trim().replace(/^\$/, '').replace(/\s+/g, ' ').toLowerCase();
export function searchAssets(input: string): Asset[] {
  const q = normalize(input);
  const categoryItems = new Set(
    categories
      .filter(
        ({ name }) =>
          q.length > 1 &&
          (name.toLowerCase().startsWith(q) || (name === 'All stocks' && q === 'stocks')),
      )
      .flatMap((c) => c.items),
  );
  const score = (asset: Asset) => {
    const symbol = asset.ticker.toLowerCase();
    if (symbol === q) return 0;
    if (symbol.startsWith(q)) return 1;
    if (asset.name.toLowerCase().includes(q) || symbol.includes(q)) return 2;
    return categoryItems.has(asset) ? 3 : 4;
  };
  return assets.filter((a) => score(a) < 4).sort((a, b) => score(a) - score(b));
}
