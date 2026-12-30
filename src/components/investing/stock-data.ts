import { type Asset, money } from './market.ts';

// Editorial fixtures. Session facts come from the active quote.
const briefs: Record<string, [string, string]> = {
  LPX: [
    'Builders look to engineered siding for faster installations',
    'A group of homebuilders is testing prefinished siding on new developments. The pilot puts installation time and material waste in focus for Louisiana Pacific.',
  ],
  BROS: [
    'Dutch Bros tests a second drive-through lane at busy locations',
    'The coffee chain is measuring wait times during the morning rush. Store managers are also trying a separate pickup line for mobile orders.',
  ],
  CHGG: [
    'Chegg brings practice quizzes to more courses',
    'Students in the trial can build short quizzes from their notes. The company is tracking how often they return for another session before finals.',
  ],
  BTBT: [
    'Bit Digital weighs new data center sites',
    'The company is comparing power costs and access to fiber networks. The shortlist includes existing industrial properties that could be converted to server facilities.',
  ],
  WYNN: [
    'Weekend bookings put Wynn’s resort traffic in focus',
    'An upcoming run of concerts is drawing visitors to the Strip. Hotel operators are adjusting weekend room prices as reservations come in.',
  ],
  EPAM: [
    'EPAM teams expand cloud migration trials',
    'The pilot pairs engineers with enterprise clients moving legacy applications to the cloud. The next phase will measure reliability and maintenance costs.',
  ],
  XPO: [
    'XPO adds overnight routes between regional hubs',
    'The freight carrier is testing a new schedule to cut time at loading docks. Initial routes connect warehouses handling smaller shipments.',
  ],
  GALT: [
    'Galectin outlines research priorities for the coming year',
    'The research team is reviewing its study schedule and coordinating with partner sites. The update covers trial logistics and includes no efficacy results.',
  ],
  SNAP: [
    'Snap tests interactive product previews in chat',
    'The pilot lets small groups compare products using shared lenses. Participating retailers will see how often friends revisit a preview.',
  ],
  NVDA: [
    'NVIDIA chip demand puts data center capacity in focus',
    'Cloud providers are reserving space for the next wave of accelerated computing clusters. Power availability and cooling upgrades will shape how quickly the new systems come online.',
  ],
  AAPL: [
    'Apple explores new ways to bring on-device AI to developers',
    'A small group of app makers is testing offline tools for summarizing text and organizing images. Early feedback centers on battery use and response times on older devices.',
  ],
  TSLA: [
    'Tesla expands charging trials along busy travel corridors',
    'The automaker is testing larger charging hubs ahead of peak travel weekends. The pilot tracks wait times and how quickly drivers can find an available stall.',
  ],
  AMZN: [
    'Amazon tries smaller sorting hubs for same-day deliveries',
    'The network experiment puts popular items closer to customers. Teams are comparing delivery speed and the number of stops drivers make on each route.',
  ],
  META: [
    'Meta tests new video tools for small advertisers',
    'A trial lets merchants turn product catalogs into short video ads. The company is measuring how often viewers visit a store after watching.',
  ],
  MSFT: [
    'Microsoft adds capacity for enterprise cloud workloads',
    'New server deployments are aimed at businesses running AI tools alongside existing databases. Engineers are prioritizing regions with the longest reservation queues.',
  ],
  ABUS: [
    'Arbutus reviews the next phase of its research program',
    'The company is assessing lab capacity and coordinating work with partner sites. The update focuses on timelines for the coming year.',
  ],
  VOO: [
    'Large-cap technology leads the S&P 500 higher',
    'Chipmakers and software companies account for much of the move. The largest constituents have the greatest influence on this market-cap-weighted fund.',
  ],
  GOOGL: [
    'Alphabet pilots new search tools for local businesses',
    'Merchants can preview how products appear in nearby searches. The trial includes inventory updates and pickup times from participating stores.',
  ],
  AMD: [
    'AMD puts energy efficiency in the spotlight for server buyers',
    'Hardware partners are testing new configurations for shared computing clusters. The evaluation compares throughput per watt across a mix of workloads.',
  ],
  BTC: [
    'Bitcoin trading picks up during the US session',
    'Larger trades arrive as North American desks open. Order books show the strongest activity near the middle of the day’s range.',
  ],
  ETH: [
    'Ethereum developers test changes to network capacity',
    'A test network is running larger batches of transactions. Developers are measuring how long nodes take to process each batch during peak demand.',
  ],
  SOL: [
    'Solana developers put wallet payments to the test',
    'A pilot with online stores measures checkout speed during busy periods. The teams are also tracking how often customers retry a transaction.',
  ],
};

const published: Record<string, string> = {
  NVDA: '1h',
  BTC: '2h',
  TSLA: '3h',
  MSFT: '4h',
  VOO: '5h',
  AMZN: '6h',
};

export function marketBrief(asset: Asset) {
  const [headline, body] = briefs[asset.ticker];
  return { source: 'Market Brief', time: published[asset.ticker] ?? '1h', headline, body };
}

export function stockData(asset: Asset, quote?: { low: number; high: number; volume: number }) {
  const { ticker, price, name, change } = asset;
  const low = quote ? quote.low / 1e6 : price;
  const high = quote ? quote.high / 1e6 : price;
  const news = [
    marketBrief(asset),
    {
      source: 'Session report',
      time: 'Now',
      headline:
        name +
        ' ' +
        (change >= 0 ? 'gains ' : 'falls ') +
        Math.abs(change).toFixed(2) +
        '% in today’s session',
      body:
        ticker +
        ' has traded between ' +
        money(low) +
        ' and ' +
        money(high) +
        '. The latest price is ' +
        money(price) +
        '.' +
        (quote ? ' Session volume is ' + quote.volume.toLocaleString('en-US') + '.' : ''),
    },
  ];
  return { news, low, high };
}
