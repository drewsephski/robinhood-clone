import { router } from 'expo-router';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CirclePlus from 'lucide-react-native/icons/circle-plus';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Arrow } from '@/components/arrow';
import { Chart } from './chart';
import { type Account, type Asset, money, percent } from './market';
import { OrderTicket } from './order-ticket';
import { useWatchlist } from './quotes';
import { NewsSheet } from './market-news';
import { stockData } from './stock-data';
import { formatShares, shares } from './trading';
import { green, line, muted, orange, s, Sheet, Row } from './ui';
import { Activity, Controls } from './activity';
import { valueOf, priceLabel } from '../../trading/math';
import { marked, useQuote, type PortfolioStore, usePortfolio } from './use-portfolio';

type Props = { userId: string; asset: Asset; account: Account };

function Figures({ data }: { data: string[][] }) {
  return (
    <View style={styles.grid}>
      {data.map(([key, value]) => (
        <View key={key} style={styles.cell}>
          <Text style={s.note}>{key}</Text>
          <Text style={[s.text, s.bold]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function Position({ asset, portfolio }: { asset: Asset; portfolio: PortfolioStore }) {
  const { book } = portfolio;
  const lot = book.positions[asset.ticker];
  if (!lot) return null;
  const balance = valueOf(lot.units, portfolio.market!.quotes[asset.ticker].last);
  const value = balance / 100;
  const diversity = portfolio.balance ? (100 * balance) / portfolio.balance : 0;
  const cost = lot.cost / 100;
  const gain = (balance - lot.cost) / 100;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={s.heading}>
        Your position
      </Text>
      <Figures
        data={[
          [asset.crypto ? 'Units' : 'Shares', formatShares(lot.units)],
          ['Market value', money(value)],
          ['Average cost', money(cost / shares(lot.units))],
          ['Portfolio diversity', diversity < 0.01 ? '<0.01%' : diversity.toFixed(2) + '%'],
        ]}
      />
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Text style={s.text}>Total return</Text>
        <Text style={[s.text, s.bold, { color: gain >= 0 ? green : orange }]}>
          {gain >= 0 ? '+' : ''}
          {money(gain)}
          {cost > 0 ? ' (' + percent((100 * gain) / cost) + ')' : ''}
        </Text>
      </View>
    </View>
  );
}

function Research({ asset }: { asset: Asset }) {
  const q = useQuote(asset.ticker)!;
  const { news } = useMemo(() => stockData(asset, q), [asset, q]);
  const low = q.low / 1e6,
    high = q.high / 1e6;
  const stats = [
    ['Bid', priceLabel(q.bid)],
    ['Ask', priceLabel(q.ask)],
    ['Open', priceLabel(q.open)],
    ['Previous close', priceLabel(q.previous)],
    ['Volume', q.volume.toLocaleString('en-US')],
    ['Session', q.stale ? 'Stale' : q.openNow ? 'Open' : 'Closed'],
  ];
  const [article, setArticle] = useState<(typeof news)[number] | null>(null);
  const color = asset.change >= 0 ? green : orange;
  const spot = `${high === low ? 50 : ((asset.price - low) * 100) / (high - low)}%` as const;
  return (
    <>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={s.heading}>
          Stats
        </Text>
        <View style={{ gap: 12 }}>
          <View style={s.row}>
            <Text style={s.note}>Day’s range</Text>
            <Text style={s.note}>
              {money(low)} – {money(high)}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={{ width: spot, height: 4, borderRadius: 4, backgroundColor: color }} />
            <View style={[styles.marker, { left: spot, backgroundColor: color }]} />
          </View>
        </View>
        <Figures data={stats} />
      </View>
      <View style={[styles.section, { gap: 0 }]}>
        <Text accessibilityRole="header" style={s.heading}>
          News
        </Text>
        {news.map((story) => (
          <Pressable
            key={story.source}
            accessibilityRole="button"
            onPress={() => setArticle(story)}
            style={({ hovered, pressed }) => [s.item, (pressed || hovered) && s.active]}
          >
            {({ pressed }) => (
              <>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={s.note}>
                    {story.source} · {story.time}
                  </Text>
                  <Text style={[s.text, s.bold]}>{story.headline}</Text>
                </View>
                <Arrow direction="next" pressed={pressed} color={muted} size={19} />
              </>
            )}
          </Pressable>
        ))}
        <Text style={[s.note, { marginTop: 14 }]}>
          News is illustrative. Prices use the paper account’s selected feed.
        </Text>
      </View>
      {article && <NewsSheet story={article} asset={asset} close={() => setArticle(null)} />}
    </>
  );
}

export function StockScreen({ userId, asset: base, account }: Props) {
  const asset = marked(base, useQuote(base.ticker));
  const [panel, setPanel] = useState<'Activity' | 'Alerts & schedules' | null>(null);
  const portfolio = usePortfolio(userId, account);
  const { warning } = portfolio;
  const watch = useWatchlist(userId);
  const saved = watch.symbols.includes(asset.ticker);
  const WatchIcon = saved ? CircleCheck : CirclePlus;
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { top, bottom } = useSafeAreaInsets();
  const [trading, setTrading] = useState(false);
  const [disclosure, setDisclosure] = useState(false);
  const close = () => setTrading(false);
  const color = asset.change >= 0 ? green : orange;
  const ticket = { asset, account, portfolio };
  return (
    <View nativeID="stock" style={styles.page}>
      <View style={[styles.header, { paddingTop: top + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to dashboard"
          style={s.round}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard'))}
        >
          {({ pressed }) => <Arrow direction="left" pressed={pressed} size={22} />}
        </Pressable>
        <Text style={[s.text, s.bold]}>{asset.ticker}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Remove from watchlist' : 'Add to watchlist'}
          style={styles.watch}
          onPress={() => watch.toggle(asset.ticker)}
        >
          <WatchIcon color={color} size={28} strokeWidth={2.2} />
        </Pressable>
      </View>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.frame, wide && styles.columns, { paddingBottom: bottom + 48 }]}>
          <View style={wide ? { flex: 1 } : undefined}>
            {!!(watch.warning || warning) && (
              <Text style={s.note} accessibilityRole="alert">
                {watch.warning || warning}
              </Text>
            )}
            <View style={[s.row, { marginBottom: 4 }]}>
              <Text
                accessibilityRole="header"
                style={[s.heading, { flex: 1, fontSize: wide ? 31 : 24 }]}
              >
                {asset.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDisclosure(true)}
                style={s.badge}
              >
                <Text style={s.tag}>Paper trading</Text>
              </Pressable>
            </View>
            {portfolio.ready && (
              <>
                <Chart item={asset} portfolio={portfolio} />
                <Position asset={asset} portfolio={portfolio} />
                <Row
                  label="Activity"
                  value={portfolio.book.pending.length + ' pending'}
                  action={() => setPanel('Activity')}
                />
                <Row label="Alerts & schedules" action={() => setPanel('Alerts & schedules')} />
                <Research asset={asset} />
              </>
            )}
          </View>
          {wide && (
            <View nativeID="stock-ticket" style={styles.ticket}>
              <OrderTicket {...ticket} />
            </View>
          )}
        </View>
      </ScrollView>
      {!wide && (
        <View style={[s.row, styles.footer, { paddingBottom: Math.max(14, bottom) }]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.text, s.bold]}>{account}</Text>
            <Text style={[s.note, width < 370 && { fontSize: 12 }]}>
              {portfolio.ready ? money(portfolio.power / 100) : '…'} buying power
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTrading(true)}
            style={[s.button, { backgroundColor: color, width: width < 370 ? '34%' : '39%' }]}
          >
            <Text style={[s.text, s.bold]}>Trade</Text>
          </Pressable>
        </View>
      )}
      {!wide && trading && (
        <Sheet title={asset.ticker} close={close}>
          {(dismiss) => <OrderTicket {...ticket} onDone={() => dismiss(close)} />}
        </Sheet>
      )}
      {panel && (
        <Sheet title={panel} close={() => setPanel(null)}>
          {panel === 'Activity' ? (
            <Activity portfolio={portfolio} />
          ) : (
            <Controls portfolio={portfolio} symbol={asset.ticker} />
          )}
        </Sheet>
      )}
      {disclosure && (
        <Sheet title="Paper trading" close={() => setDisclosure(false)}>
          <Text style={s.text}>
            Paper orders use simulated cash and server-side quotes. Execution prices may vary. No
            real money or securities change hands.
          </Text>
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'white', overflow: 'hidden' },
  header: {
    ...s.row,
    paddingHorizontal: 16,
    paddingBottom: 12,
    width: '100%',
    maxWidth: 1160,
    alignSelf: 'center',
  },
  watch: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  frame: {
    width: '100%',
    maxWidth: 700,
    paddingHorizontal: 24,
    paddingTop: 12,
    alignSelf: 'center',
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    maxWidth: 1160,
    gap: 58,
    paddingTop: 24,
  },
  ticket: {
    borderWidth: 1,
    borderColor: line,
    width: 350,
    padding: 22,
    paddingTop: 10,
    borderRadius: 20,
    boxShadow: '0 5px 26px #00000008',
    overflow: 'hidden',
  },
  section: { borderTopWidth: 1, borderTopColor: line, paddingVertical: 26, gap: 21 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 20 },
  cell: { width: '50%', gap: 4, paddingRight: 6 },
  track: { height: 4, borderRadius: 4, backgroundColor: line, marginHorizontal: 4 },
  marker: {
    width: 14,
    height: 14,
    top: -5,
    marginLeft: -7,
    position: 'absolute',
    borderRadius: 7,
    borderWidth: 2,
    borderColor: 'white',
  },
  footer: { borderTopWidth: 1, borderTopColor: line, paddingTop: 14, paddingHorizontal: 20 },
});
