import { marked, useFrame } from './use-portfolio';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Bitcoin from 'lucide-react-native/icons/bitcoin';
import Cpu from 'lucide-react-native/icons/cpu';
import Layers from 'lucide-react-native/icons/layers';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import HeartPulse from 'lucide-react-native/icons/heart-pulse';
import Building from 'lucide-react-native/icons/building-2';
import BrainCircuit from 'lucide-react-native/icons/brain-circuit';

import { Arrow } from '@/components/arrow';
import { Slide } from '@/components/slide';
import { Sparkline } from './chart';
import { News } from './market-news';
import Chart from 'lucide-react-native/icons/chart-no-axes-combined';
import { CompanyMark } from './discover-art';
import {
  categories,
  headlines,
  movers,
  moverFilters,
  searchAssets,
  searchNews,
  trending,
  type MoverFilter,
} from './discover-data';
import { type Asset, money, percent } from './market';
import { Quotes } from './quotes';
import { green, Icon, line, muted, orange, s, Sheet } from './ui';

type SearchProps = { query: string; change: (text: string) => void };
type Open = (asset: Asset) => void;
type Collection = { name: string; items: readonly Asset[] };

export function SearchBar({ query, change }: SearchProps) {
  const { width } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.search, focused && { borderColor: '#657078' }]}>
      <Icon name="Search" size={20} color={muted} />
      <TextInput
        accessibilityLabel="Search assets"
        nativeID="asset-search"
        placeholder={width < 365 ? 'Search investments' : 'Search stocks, ETFs & crypto'}
        placeholderTextColor={muted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        value={query}
        onChangeText={change}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.field}
      />
      {query.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          onPress={() => change('')}
          style={styles.clear}
        >
          <Icon name="close" color="white" size={16} />
        </Pressable>
      )}
    </View>
  );
}

function Heading({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <View style={s.row}>
      <Text accessibilityRole="header" style={s.heading}>
        {label}
      </Text>
      {onPress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Show all ' + label.toLowerCase()}
          onPress={onPress}
          style={styles.more}
        >
          {({ pressed }) => (
            <>
              <Text style={s.bold}>Show all</Text>
              <Arrow direction="next" size={16} pressed={pressed} />
            </>
          )}
        </Pressable>
      )}
    </View>
  );
}

function Trending({ open, showAll }: { open: Open; showAll: () => void }) {
  const { width } = useWindowDimensions();
  const frame = useFrame();
  const [space, setSpace] = useState(0);
  const wide = width >= 900;
  const cardWidth = wide && space ? Math.floor((space - 48) / 5) : 150;
  return (
    <View style={styles.section} onLayout={(e) => setSpace(e.nativeEvent.layout.width)}>
      <Heading label="Trending stocks" onPress={showAll} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={!wide && styles.bleed}
        contentContainerStyle={[{ gap: 12 }, !wide && { paddingHorizontal: 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {trending.slice(0, 5).map((base) => {
          const asset = marked(base, frame?.quotes[base.ticker]);
          const { ticker, name, price, change } = asset;
          return (
            <Pressable
              key={ticker}
              accessibilityRole="button"
              accessibilityLabel={ticker + ' ' + name + ' ' + money(price) + ' ' + percent(change)}
              onPress={() => open(asset)}
              style={({ pressed, hovered }) => [
                styles.trend,
                { width: cardWidth },
                (hovered || pressed) && s.active,
              ]}
            >
              <View style={styles.identity}>
                <CompanyMark ticker={ticker} />
                <Text style={[s.text, s.bold]}>{ticker}</Text>
              </View>
              <Sparkline width={cardWidth - 30} asset={asset} />
              <View style={[s.row, { gap: 2, flexWrap: 'wrap' }]}>
                <Text style={styles.price}>{money(price)}</Text>
                <Text style={[styles.move, { color: change >= 0 ? green : orange }]}>
                  {percent(change)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const categoryIcons = {
  Technology: [Cpu, '#276dcf'],
  Crypto: [Bitcoin, '#ec8d00'],
  ETFs: [Layers, '#008d58'],
  Consumer: [ShoppingBag, '#9943ce'],
  Healthcare: [HeartPulse, '#df3759'],
  Industrials: [Building, '#405770'],
  'AI & data': [BrainCircuit, '#087f9d'],
  'All stocks': [Chart, '#008b27'],
} as const;

function Categories({ show }: { show: (category: Collection) => void }) {
  const compact = useWindowDimensions().width < 1040;
  return (
    <View style={styles.section}>
      <Heading label="Categories" />
      <View style={styles.categories}>
        {categories.map((category) => {
          const [CategoryIcon, color] = categoryIcons[category.name];
          return (
            <Pressable
              key={category.name}
              accessibilityRole="button"
              onPress={() => show(category)}
              style={({ pressed, hovered }) => [
                styles.category,
                compact && { paddingHorizontal: 9, gap: 5 },
                (pressed || hovered) && s.active,
              ]}
            >
              <CategoryIcon color={color} size={compact ? 17 : 19} />
              <Text style={[styles.categoryName, compact && { fontSize: 13 }]}>
                {category.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TopMovers({ open, show }: { open: Open; show: (collection: Collection) => void }) {
  const [filter, setFilter] = useState<MoverFilter>('All');
  const frame = useFrame();
  const filtered = movers(filter, (a) => marked(a, frame?.quotes[a.ticker]));
  const { width } = useWindowDimensions();
  return (
    <View style={{ flexGrow: 1 }}>
      <Heading
        label="Top movers"
        onPress={() =>
          show({
            name: filter === 'All' ? 'Top movers' : 'Top ' + filter.toLowerCase(),
            items: filtered,
          })
        }
      />
      <View style={styles.filters}>
        {moverFilters.map((f) => (
          <Pressable
            key={f}
            accessibilityRole="tab"
            accessibilityState={{ selected: f === filter }}
            onPress={() => setFilter(f)}
            style={({ pressed, hovered }) => [
              styles.filter,
              (pressed || hovered) && s.active,
              f === filter && styles.selected,
            ]}
          >
            <Text style={[s.bold, { color: f === filter ? 'white' : '#111' }]}>{f}</Text>
          </Pressable>
        ))}
      </View>
      <Slide fill={false} index={moverFilters.indexOf(filter)}>
        <Quotes items={filtered.slice(0, width >= 900 ? 8 : 5)} open={open} />
      </Slide>
    </View>
  );
}

export function Discover({ query, open }: { query: string; open: Open }) {
  const [collection, setCollection] = useState<Collection | null>(null);
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const q = query.trim().toLowerCase();
  const matches = q ? searchAssets(q) : [];
  const stories = q ? searchNews(q, matches) : headlines;
  return (
    <Slide index={q ? 1 : 0} fill={false}>
      <View style={{ gap: 30 }}>
        {!q && (
          <>
            <Trending
              open={open}
              showAll={() => setCollection({ name: 'Trending stocks', items: trending })}
            />
            <Categories show={setCollection} />
          </>
        )}
        <View style={wide ? styles.columns : { gap: 34 }}>
          <View style={wide ? { flex: 1.15 } : undefined}>
            {q ? (
              <View style={styles.section}>
                <Heading label="Search results" />
                {matches.length ? (
                  <Quotes items={matches} open={open} />
                ) : (
                  <Text accessibilityLiveRegion="polite" style={s.note}>
                    No matching investments. Try a ticker, name or category.
                  </Text>
                )}
              </View>
            ) : (
              <TopMovers open={open} show={setCollection} />
            )}
          </View>
          {stories.length > 0 && (
            <View style={wide ? { flex: 1 } : undefined}>
              <News stories={stories} open={open} />
            </View>
          )}
        </View>
        {!!q && !matches.length && <Categories show={setCollection} />}
      </View>
      {collection && (
        <Sheet title={collection.name} close={() => setCollection(null)}>
          {(dismiss) => (
            <Quotes
              items={collection.items}
              open={(asset) =>
                dismiss(() => {
                  setCollection(null);
                  open(asset);
                })
              }
            />
          )}
        </Sheet>
      )}
    </Slide>
  );
}

const styles = StyleSheet.create({
  search: {
    flex: 1,
    marginLeft: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: '#f3f5f6',
    borderRadius: 30,
    minHeight: 46,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  field: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: '#090a0a',
    paddingVertical: 10,
  },
  clear: {
    width: 23,
    height: 23,
    borderRadius: 16,
    backgroundColor: muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: 16 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 35 },
  bleed: { marginHorizontal: -24 },
  trend: { borderWidth: 1, borderColor: line, borderRadius: 14, padding: 14, gap: 14 },
  identity: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  price: { fontSize: 15, fontWeight: '500', fontVariant: ['tabular-nums'] },
  move: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  category: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 13,
    minHeight: 42,
    borderRadius: 28,
    borderColor: line,
    borderWidth: 1,
  },
  categoryName: { fontSize: 14, fontWeight: '500', color: '#090a0a' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 56 },
  filters: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  filter: {
    borderRadius: 22,
    paddingHorizontal: 16,
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: '#f3f5f6',
  },
  selected: { backgroundColor: '#0b0d0d' },
});
