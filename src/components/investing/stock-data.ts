import { type Asset, money, series } from './market.ts';

// Synthetic session volume and editorial briefs for the fixed market snapshot.
const briefs: Record<string, [number, string, string]> = {
  LPX: [
    1.32,
    'Builders look to engineered siding for faster installations',
    'A group of homebuilders is testing prefinished siding on new developments. The pilot puts installation time and material waste in focus for Louisiana Pacific.',
  ],
  BROS: [
    3.81,
    'Dutch Bros tests a second drive-through lane at busy locations',
    'The coffee chain is measuring wait times during the morning rush. Store managers are also trying a separate pickup line for mobile orders.',
  ],
  CHGG: [
    5.42,
    'Chegg brings practice quizzes to more courses',
    'Students in the trial can build short quizzes from their notes. The company is tracking how often they return for another session before finals.',
  ],
  BTBT: [
    18.25,
    'Bit Digital weighs new data center sites',
    'The company is comparing power costs and access to fiber networks. The shortlist includes existing industrial properties that could be converted to server facilities.',
  ],
  WYNN: [
    2.14,
    'Weekend bookings put Wynn’s resort traffic in focus',
    'An upcoming run of concerts is drawing visitors to the Strip. Hotel operators are adjusting weekend room prices as reservations come in.',
  ],
  EPAM: [
    0.72,
    'EPAM teams expand cloud migration trials',
    'The pilot pairs engineers with enterprise clients moving legacy applications to the cloud. The next phase will measure reliability and maintenance costs.',
  ],
  XPO: [
    1.24,
    'XPO adds overnight routes between regional hubs',
    'The freight carrier is testing a new schedule to cut time at loading docks. Initial routes connect warehouses handling smaller shipments.',
  ],
  GALT: [
    0.55,
    'Galectin outlines research priorities for the coming year',
    'The research team is reviewing its study schedule and coordinating with partner sites. The update covers trial logistics and includes no efficacy results.',
  ],
  SNAP: [
    31.45,
    'Snap tests interactive product previews in chat',
    'The pilot lets small groups compare products using shared lenses. Participating retailers will see how often friends revisit a preview.',
  ],
  NVDA: [
    176.32,
    'NVIDIA chip demand puts data center capacity in focus',
    'Cloud providers are reserving space for the next wave of accelerated computing clusters. Power availability and cooling upgrades will shape how quickly the new systems come online.',
  ],
  AAPL: [
    54.38,
    'Apple explores new ways to bring on-device AI to developers',
    'A small group of app makers is testing offline tools for summarizing text and organizing images. Early feedback centers on battery use and response times on older devices.',
  ],
  TSLA: [
    86.72,
    'Tesla expands charging trials along busy travel corridors',
    'The automaker is testing larger charging hubs ahead of peak travel weekends. The pilot tracks wait times and how quickly drivers can find an available stall.',
  ],
  AMZN: [
    40.16,
    'Amazon tries smaller sorting hubs for same-day deliveries',
    'The network experiment puts popular items closer to customers. Teams are comparing delivery speed and the number of stops drivers make on each route.',
  ],
  META: [
    14.81,
    'Meta tests new video tools for small advertisers',
    'A trial lets merchants turn product catalogs into short video ads. The company is measuring how often viewers visit a store after watching.',
  ],
  MSFT: [
    22.15,
    'Microsoft adds capacity for enterprise cloud workloads',
    'New server deployments are aimed at businesses running AI tools alongside existing databases. Engineers are prioritizing regions with the longest reservation queues.',
  ],
  ABUS: [
    1.41,
    'Arbutus reviews the next phase of its research program',
    'The company is assessing lab capacity and coordinating work with partner sites. The update focuses on timelines for the coming year.',
  ],
  VOO: [
    6.27,
    'Large-cap technology leads the S&P 500 higher',
    'Chipmakers and software companies account for much of the move. The largest constituents have the greatest influence on this market-cap-weighted fund.',
  ],
  GOOGL: [
    28.51,
    'Alphabet pilots new search tools for local businesses',
    'Merchants can preview how products appear in nearby searches. The trial includes inventory updates and pickup times from participating stores.',
  ],
  AMD: [
    45.93,
    'AMD puts energy efficiency in the spotlight for server buyers',
    'Hardware partners are testing new configurations for shared computing clusters. The evaluation compares throughput per watt across a mix of workloads.',
  ],
  BTC: [
    28930,
    'Bitcoin trading picks up during the US session',
    'Larger trades arrive as North American desks open. Order books show the strongest activity near the middle of the day’s range.',
  ],
  ETH: [
    416950,
    'Ethereum developers test changes to network capacity',
    'A test network is running larger batches of transactions. Developers are measuring how long nodes take to process each batch during peak demand.',
  ],
  SOL: [
    6893450,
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
  const [, headline, body] = briefs[asset.ticker];
  return { source: 'Market Brief', time: published[asset.ticker] ?? '1h', headline, body };
}

export function stockData(asset: Asset) {
  const { ticker, price, name, change, crypto } = asset;
  const day = series(asset, '1D');
  const year = series(asset, '1Y');
  const [base] = briefs[ticker];
  const volume = (n: number) =>
    crypto ? Math.round(n).toLocaleString('en-US') : n.toFixed(2) + 'M';
  const average = base * (1 + change / 12);
  const low = Math.min(...day);
  const high = Math.max(...day);
  const stats = [
    ['Open', money(day[1])],
    ['Previous close', money(day[0])],
    ['Today’s high', money(high)],
    ['Today’s low', money(low)],
    ['52 week high', money(Math.max(high, ...year))],
    ['52 week low', money(Math.min(low, ...year))],
    ['Volume', volume(base)],
    ['Average volume', volume(average)],
  ];
  const news = [
    marketBrief(asset),
    {
      source: 'Closing Bell',
      time: '3h',
      headline:
        name +
        (change > 0 ? ' gains ' : ' falls ') +
        Math.abs(change).toFixed(2) +
        '% in today’s session',
      body:
        ticker +
        ' moved between ' +
        money(low) +
        ' and ' +
        money(high) +
        ' before finishing at ' +
        money(price) +
        '. Trading volume came in at ' +
        volume(base) +
        (crypto ? ' units' : ' shares') +
        ', ' +
        (base > average ? 'above' : 'below') +
        ' the daily average of ' +
        volume(average) +
        '.',
    },
  ];
  return { stats, news, low, high };
}
