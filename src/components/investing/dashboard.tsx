import { privateBeta } from '@/lib/beta';
import { valueOf } from '../../trading/math';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Slide } from '@/components/slide';
import { Predictions, usePredictions } from './predictions';
import { WhatsNew } from '@/components/account/whats-new';
import { usePortfolio } from './use-portfolio';
import { Activity, Controls } from './activity';
import { basis } from '../../trading/engine';
import { Chart } from './chart';
import { Highlights } from './highlights';
import { type Account, type Asset, assets, money } from './market';
import { Discover, SearchBar } from './discover';
import { Quotes, useWatchlist, Watchlist } from './quotes';
import { Icon, line, muted, Row, s, Sheet } from './ui';

const tabs = ['Investing', 'Crypto', 'Search', 'Lists', 'Account'] as const;
const portfolios = ['Investing', 'Roth IRA', 'Predict'] as const;
type Tab = (typeof tabs)[number];
type Portfolio = (typeof portfolios)[number];
type Panel =
  | 'Menu'
  | 'Buying power'
  | 'Portfolio breakdown'
  | 'What’s new'
  | 'Cash'
  | 'Activity'
  | 'Alerts & schedules'
  | 'Disclosures';
type Props = {
  user: { id: string; isAnonymous?: boolean | null };
  signOut: () => void;
  signingOut: boolean;
  error: string;
};

function Dock({
  active,
  select,
  wide,
}: {
  active: Tab;
  select: (tab: Tab) => void;
  wide: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [dockWidth, setDockWidth] = useState(0);
  const tabWidth = (dockWidth - 12) / tabs.length;
  return (
    <View
      nativeID="dashboard-dock"
      onLayout={(event) => setDockWidth(event.nativeEvent.layout.width)}
      style={[styles.dock, { bottom: Math.max(14, bottom), maxWidth: wide ? 660 : 440 }]}
    >
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 5,
            bottom: 5,
            left: 5,
            width: tabWidth,
            borderRadius: 35,
            backgroundColor: '#ebebeb',
            transform: [{ translateX: tabs.indexOf(active) * tabWidth }],
            transitionProperty: 'transform',
            transitionDuration: reduced ? 0 : 260,
            transitionTimingFunction: 'ease-out',
          }}
        />
      )}
      {tabs.map((tab) => (
        <Pressable
          key={tab}
          accessibilityLabel={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === tab }}
          onPress={() => select(tab)}
          style={({ pressed, hovered }) => [
            styles.tab,
            active !== tab && (pressed || hovered) && s.active,
          ]}
        >
          <Icon name={tab} size={wide ? 22 : 26} color={active === tab ? '#050505' : muted} />
          {wide && (
            <Text
              style={{ fontSize: 14, fontWeight: '600', color: active === tab ? 'black' : muted }}
            >
              {tab}
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

function PortfolioTabs({ portfolio }: { portfolio: Portfolio }) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [layout, setLayout] = useState<Partial<Record<Portfolio, { x: number; width: number }>>>(
    {},
  );
  const pill = layout[portfolio];
  return (
    <View style={[s.row, { gap: width < 380 ? 1 : 6 }]}>
      {pill && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.current,
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              borderRadius: 30,
              borderWidth: 1,
              width: pill.width,
              transform: [{ translateX: pill.x }],
              transitionProperty: ['transform', 'width'],
              transitionDuration: reduced ? 0 : 255,
              transitionTimingFunction: 'ease-out',
            },
          ]}
        />
      )}
      {portfolios.map((p) => (
        <Pressable
          key={p}
          accessibilityRole="button"
          accessibilityState={{ selected: p === portfolio }}
          onLayout={({ nativeEvent }) => {
            const { x, width } = nativeEvent.layout;
            setLayout((previous) =>
              previous[p]?.x === x && previous[p]?.width === width
                ? previous
                : { ...previous, [p]: { x, width } },
            );
          }}
          style={styles.chip}
          onPress={() => router.setParams({ tab: 'Investing', portfolio: p })}
        >
          <Text
            style={{
              fontSize: width < 370 ? 13 : 16,
              fontWeight: '600',
              color: p === portfolio ? '#050505' : '#85898b',
            }}
          >
            {p}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Dashboard({ user, signOut, signingOut, error }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const params = useLocalSearchParams<{ tab?: string; portfolio?: string; q?: string }>();
  const tab = tabs.find((t) => t === params.tab) ?? 'Investing';
  const portfolio = portfolios.find((p) => p === params.portfolio) ?? 'Investing';
  const account: Account =
    tab === 'Crypto' ? 'Crypto' : portfolio === 'Roth IRA' ? 'Roth IRA' : 'Investing';
  const store = usePortfolio(user.id, account);
  const { book, warning, power, balance, ready } = store;
  const activeAlerts = book.rules.filter((r) => r.triggered).length;
  const cash = book.cash / 100;
  const positions = book.positions;
  const [panel, setPanel] = useState<Panel | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [query, setQuery] = useState(typeof params.q === 'string' ? params.q : '');
  function changeQuery(text: string) {
    if (params.q && !text) router.setParams({ q: undefined });
    setQuery(text);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function openAsset(asset: Asset) {
    if (tab === 'Search' && (params.q ?? '') !== query) router.setParams({ q: query });
    router.push({ pathname: '/stocks/[symbol]', params: { symbol: asset.ticker, account } });
  }
  const watch = useWatchlist(user.id);
  const predictions = usePredictions(user.id);
  const pageIndex =
    tab === 'Investing' ? portfolios.indexOf(portfolio) : portfolios.length + tabs.indexOf(tab);

  function close() {
    setPanel(null);
  }
  function select(next: Tab) {
    close();
    if (next !== 'Search') setQuery('');
    router.setParams({
      q: undefined,
      tab: next,
      portfolio: next === 'Search' && portfolio === 'Roth IRA' ? portfolio : 'Investing',
    });
  }
  const search = () => select('Search');
  const watchlist = <Watchlist list={watch.list} open={openAsset} add={search} />;
  const holdings = assets.filter((a) => Object.hasOwn(positions, a.ticker));
  const dashboard = tab === 'Crypto' || (tab === 'Investing' && portfolio !== 'Predict');

  if (panel === 'What’s new')
    return (
      <Slide index={1}>
        <WhatsNew saving={false} error="" onFinish={close} />
      </Slide>
    );
  return (
    <Slide index={0}>
      <View style={styles.page} nativeID="dashboard">
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <Pressable
            style={s.round}
            accessibilityRole="button"
            accessibilityLabel="Menu"
            onPress={() => setPanel('Menu')}
          >
            <Icon name="menu" />
          </Pressable>
          {tab === 'Search' ? (
            <>
              {wide && (
                <Text accessibilityRole="header" style={[s.heading, { marginHorizontal: 16 }]}>
                  Discover
                </Text>
              )}
              <SearchBar query={query} change={changeQuery} />
            </>
          ) : tab === 'Investing' || tab === 'Lists' ? (
            <PortfolioTabs portfolio={portfolio} />
          ) : (
            <Text style={[s.text, s.bold]}>{privateBeta ? 'Summit Paper' : 'Robinhood'}</Text>
          )}
          {wide && tab !== 'Search' && <View style={{ width: 42 }} />}
        </View>
        <Slide index={pageIndex}>
          <ScrollView
            ref={scroll}
            key={tab + portfolio}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.frame,
                wide && dashboard && styles.columns,
                wide && tab === 'Search' && { maxWidth: 1160, paddingTop: 24 },
                { paddingBottom: 124 + insets.bottom },
              ]}
            >
              {dashboard ? (
                <>
                  <View style={wide ? { flex: 1 } : undefined}>
                    {tab === 'Crypto' && (
                      <Text style={[s.heading, { marginBottom: 16 }]}>Crypto</Text>
                    )}
                    {!!warning && (
                      <Text accessibilityRole="alert" style={s.note}>
                        {warning}
                      </Text>
                    )}
                    {!!store.notice && <Text style={s.note}>{store.notice}</Text>}
                    {!ready ? (
                      <Text style={s.note}>Waiting for account balances…</Text>
                    ) : (
                      <>
                        <Chart
                          key={account}
                          portfolio={store}
                          item={account}
                          onBreakdown={() => setPanel('Portfolio breakdown')}
                        />
                        <View style={styles.buying}>
                          <Row
                            label="Buying power"
                            value={money(power / 100)}
                            action={() => setPanel('Buying power')}
                          />
                        </View>
                        <Row
                          label="Activity"
                          value={
                            book.pending.length
                              ? book.pending.length + ' pending'
                              : 'Orders & transactions'
                          }
                          action={() => setPanel('Activity')}
                        />
                        <Row
                          label="Alerts & schedules"
                          value={activeAlerts ? activeAlerts + ' reached' : undefined}
                          action={() => setPanel('Alerts & schedules')}
                        />
                        {!privateBeta && <Highlights />}
                        {!wide && <View style={styles.section}>{watchlist}</View>}
                        <View style={styles.section}>
                          <Text style={s.heading}>
                            {tab === 'Crypto' ? 'Your crypto' : 'Stocks & ETFs'}
                          </Text>
                          {!holdings.length && <Row label="Find investments" action={search} />}
                          <Quotes items={holdings} positions={positions} open={openAsset} />
                        </View>
                        <View style={styles.section}>
                          <Text style={s.heading}>Cash</Text>
                          <Row
                            label="Cash available"
                            value={money(power / 100)}
                            action={() => setPanel('Cash')}
                          />
                          <Row
                            label="Portfolio breakdown"
                            action={() => setPanel('Portfolio breakdown')}
                          />
                        </View>
                      </>
                    )}
                  </View>
                  {wide && (
                    <View nativeID="watchlist-sidebar" style={styles.sidebar}>
                      {watchlist}
                    </View>
                  )}
                </>
              ) : tab === 'Search' ? (
                <Discover query={query} open={openAsset} />
              ) : tab === 'Lists' ? (
                watchlist
              ) : tab === 'Investing' ? (
                <Predictions state={predictions} />
              ) : (
                <View style={{ gap: 12 }}>
                  <Text style={s.heading}>{user.isAnonymous ? 'Guest account' : 'My account'}</Text>
                  <Row
                    label="Investing"
                    value={ready ? money(balance / 100) : '…'}
                    action={() => select('Investing')}
                  />
                  <Row label="What’s new" action={() => setPanel('What’s new')} />
                  <Row label="Disclosures" action={() => setPanel('Disclosures')} />
                  <Row label="Home" action={() => router.replace('/')} />
                  <Pressable
                    accessibilityRole="button"
                    disabled={signingOut}
                    style={s.button}
                    onPress={signOut}
                  >
                    <Text style={s.buttonLabel}>{signingOut ? 'Signing out…' : 'Sign out'}</Text>
                  </Pressable>
                  {!!error && <Text accessibilityRole="alert">{error}</Text>}
                </View>
              )}
            </View>
          </ScrollView>
        </Slide>
        <Dock active={tab} wide={wide} select={select} />
        {panel && (
          <Sheet title={panel} close={close}>
            {panel === 'Menu' ? (
              (dismiss) => (
                <>
                  {tabs.map((t) => (
                    <Row key={t} label={t} action={() => dismiss(() => select(t))} />
                  ))}
                  <Row label="What’s new" action={() => dismiss(() => setPanel('What’s new'))} />
                </>
              )
            ) : panel === 'Activity' ? (
              <Activity portfolio={store} />
            ) : panel === 'Alerts & schedules' ? (
              <Controls portfolio={store} />
            ) : panel === 'Disclosures' ? (
              <Text style={s.text}>
                This is a paper trading simulator. Balances and trades are simulated. No orders
                reach a broker and no money leaves your bank.
              </Text>
            ) : panel === 'Portfolio breakdown' ? (
              <>
                <Text style={s.note}>{account} · Account</Text>
                <Text style={s.heading}>{money(balance / 100)}</Text>
                <Row label="Investments" value={money(balance / 100 - cash)} />
                <Row label="Realized gain" value={money(book.realized / 100)} />
                <Row
                  label="Unrealized gain"
                  value={money((balance - book.cash - basis(book)) / 100)}
                />
                {holdings.map((a) => (
                  <Row
                    key={a.ticker}
                    label={a.ticker}
                    value={
                      (
                        (balance
                          ? valueOf(
                              positions[a.ticker].units,
                              store.market!.quotes[a.ticker].last,
                            ) / balance
                          : 0) * 100
                      ).toFixed(2) + '%'
                    }
                  />
                ))}
                <Row label="Available cash" value={money(power / 100)} />
                <Text style={s.note}>
                  Drag across the chart to see historical values or tap a symbol to manage your
                  watchlist.
                </Text>
              </>
            ) : (
              <>
                <Text style={s.note}>{account} · Account</Text>
                <Text style={s.heading}>{money(power / 100)}</Text>
                <Row label="Settled cash" value={money(cash)} />
                <Row label="Reserved for orders" value={money(cash - power / 100)} />
                <Row label="Available to invest" value={money(power / 100)} />
                <Text style={s.note}>
                  Buying power is the cash available for new orders in this account. No margin is
                  included.
                </Text>
                <Controls portfolio={store} cash />
              </>
            )}
          </Sheet>
        )}
      </View>
    </Slide>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden', backgroundColor: 'white' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    width: '100%',
    maxWidth: 1160,
    alignSelf: 'center',
  },
  chip: {
    paddingHorizontal: 10,
    minHeight: 41,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 30,
  },
  current: { borderColor: line, boxShadow: '0 3px 10px #00000009', backgroundColor: 'white' },
  frame: {
    width: '100%',
    maxWidth: 700,
    alignSelf: 'center',
    paddingTop: 12,
    paddingHorizontal: 24,
  },
  columns: {
    flexDirection: 'row',
    maxWidth: 1160,
    alignItems: 'flex-start',
    gap: 48,
    paddingTop: 30,
  },
  sidebar: { width: 388, padding: 18, borderWidth: 1, borderColor: line, borderRadius: 18 },
  buying: { borderTopWidth: 1, borderTopColor: line, marginBottom: 18 },
  section: { marginTop: 34, gap: 12 },
  dock: {
    position: 'absolute',
    alignSelf: 'center',
    width: '91%',
    borderRadius: 48,
    padding: 5,
    borderWidth: 1,
    borderColor: '#d8dde0',
    backgroundColor: '#fffffff7',
    boxShadow: '0 5px 24px #0713171a',
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    minHeight: 50,
    borderRadius: 35,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
