import { Reveal } from '@/components/reveal';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Zap from 'lucide-react-native/icons/zap';
import { Arrow } from '@/components/arrow';
import { readLocal, writeLocal } from './local-data';
import { Chart, Sparkline } from './chart';
import { type Asset, assets, defaultSymbols, money, percent } from './market';
import { Icon, green, line, muted, orange, s, Sheet } from './ui';

export function useWatchlist(userId: string) {
  const key = 'summit.watchlist.' + userId;
  const [warning, setWarning] = useState('');
  const [symbols, setSymbols] = useState<string[]>(() => {
    try {
      const stored = readLocal(key);
      return stored === null ? defaultSymbols : stored.split(',').filter(Boolean);
    } catch {
      return defaultSymbols;
    }
  });
  function toggle(symbol: string) {
    const next = symbols.includes(symbol)
      ? symbols.filter((t) => t !== symbol)
      : [...symbols, symbol];
    setSymbols(next);
    try {
      writeLocal(key, next.join(','));
      setWarning('');
    } catch {
      setWarning('Changes will only last for this session.');
    }
  }
  const list = symbols.flatMap((symbol) => assets.filter((a) => a.ticker === symbol));
  return { list, symbols, toggle, warning };
}

type OnOpen = (asset: Asset) => void;
export function Quotes({
  items,
  open,
  positions,
  watchlist = false,
}: {
  items: Asset[];
  open: OnOpen;
  positions?: Record<string, number>;
  watchlist?: boolean;
}) {
  return (
    <View>
      {items.map((asset) => {
        const { ticker, change, price, name } = asset;
        const value = positions?.[ticker];
        return (
          <Pressable
            key={ticker}
            accessibilityRole="button"
            accessibilityLabel={ticker + ' ' + name + ' ' + percent(change)}
            onPress={() => open(asset)}
            style={({ pressed, hovered }) => [styles.quote, (hovered || pressed) && s.active]}
          >
            <View style={styles.names}>
              <Text style={styles.symbol}>{ticker}</Text>
              <Text numberOfLines={1} style={styles.detail}>
                {value
                  ? (value / price).toLocaleString('en-US', { maximumFractionDigits: 4 }) +
                    (asset.crypto ? ' units' : ' shares')
                  : name}
              </Text>
            </View>
            <Sparkline asset={asset} compact={watchlist} />
            <View style={[styles.prices, watchlist && { minWidth: 85 }]}>
              {!watchlist && <Text style={styles.price}>{money(value ?? price)}</Text>}
              <Text style={[styles.pill, { backgroundColor: change >= 0 ? green : orange }]}>
                {percent(change)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Watchlist({ list, open, add }: { list: Asset[]; open: OnOpen; add: () => void }) {
  const [expanded, setExpanded] = useState(true);
  return (
    <View accessibilityLabel="Watchlist">
      <View style={[s.row, { marginBottom: 8 }]}>
        <View style={styles.lightning}>
          <Zap size={24} color="#ffa400" strokeWidth={1.35} />
        </View>
        <View style={{ flex: 1, gap: 3, marginLeft: 6 }}>
          <Text accessibilityRole="header" style={s.text}>
            My First List
          </Text>
          <Text style={styles.detail}>
            {list.length} {list.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add to watchlist"
          style={s.round}
          onPress={add}
        >
          <Icon name="plus" size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Collapse watchlist' : 'Expand watchlist'}
          accessibilityState={{ expanded }}
          style={s.round}
          onPress={() => setExpanded(!expanded)}
        >
          {({ pressed }) => (
            <Arrow pressed={pressed} direction={expanded ? 'collapse' : 'expand'} size={20} />
          )}
        </Pressable>
      </View>
      <Reveal visible={expanded}>
        <Quotes items={list} open={open} watchlist />
        {!list.length && (
          <Text style={s.note}>Use + to find stocks, funds and crypto to follow.</Text>
        )}
      </Reveal>
    </View>
  );
}

export function Search({ open }: { open: OnOpen }) {
  const [q, setQ] = useState('');
  const items = assets.filter((a) =>
    (a.ticker + ' ' + a.name).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <View style={{ gap: 16 }}>
      <Text style={s.heading}>Search</Text>
      <TextInput
        accessibilityLabel="Search assets"
        placeholder="Search stocks, ETFs & crypto"
        placeholderTextColor={muted}
        autoCorrect={false}
        value={q}
        onChangeText={setQ}
        style={styles.input}
      />
      {items.length ? (
        <Quotes items={items} open={open} />
      ) : (
        <Text style={s.note}>No matching symbols. Try a different name or ticker.</Text>
      )}
    </View>
  );
}

export function QuoteDetail({
  asset,
  close,
  watch,
}: {
  asset: Asset;
  close: () => void;
  watch: ReturnType<typeof useWatchlist>;
}) {
  const saved = watch.symbols.includes(asset.ticker);
  return (
    <Sheet close={close} title={asset.name + ' · ' + asset.ticker}>
      <Chart item={asset} />
      <Text style={s.note}>Price history · USD</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => watch.toggle(asset.ticker)}
        style={s.button}
      >
        <Text style={s.buttonLabel}>{saved ? 'Remove from watchlist' : 'Add to watchlist'}</Text>
      </Pressable>
      {!!watch.warning && <Text style={s.note}>{watch.warning}</Text>}
    </Sheet>
  );
}
const styles = StyleSheet.create({
  quote: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomColor: line,
    borderBottomWidth: 1,
    minHeight: 80,
  },
  lightning: {
    width: 48,
    height: 64,
    borderRadius: 4,
    backgroundColor: '#f5f7f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { fontSize: 15, color: '#050505' },
  names: { flex: 1, minWidth: 0, gap: 3 },
  detail: { color: muted, fontSize: 13, lineHeight: 20 },
  prices: { flex: 1, alignItems: 'flex-end', gap: 4, minWidth: 96 },
  price: { fontSize: 14, fontWeight: '500', fontVariant: ['tabular-nums'] },
  pill: {
    fontVariant: ['tabular-nums'],
    fontWeight: '400',
    fontSize: 15,
    minWidth: 85,
    textAlign: 'center',
    color: 'white',
    borderRadius: 6,
    lineHeight: 20,
    paddingVertical: 7,
    overflow: 'hidden',
  },
  input: {
    backgroundColor: '#f1f4f5',
    fontSize: 16,
    color: '#080808',
    padding: 15,
    borderRadius: 14,
  },
});
