// The v1 reference prices are immutable migration inputs and simulation anchors.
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

export const periods = ['1D', '1W', '1M', '3M', 'YTD', '1Y', 'ALL'] as const;
export type Period = (typeof periods)[number];
