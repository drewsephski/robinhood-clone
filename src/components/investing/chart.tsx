import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useQuote, type PortfolioStore } from './use-portfolio';
import { useChart } from './use-chart';
import { Slide } from '@/components/slide';
import { Arrow } from '@/components/arrow';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import {
  type Account,
  type Asset,
  type Period,
  money,
  periods,
  periodLabel,
  plot,
  percent,
} from './market';
import { green, Icon, muted, orange, Row, s, Sheet } from './ui';

export function Sparkline({
  asset,
  compact = false,
  width = 96,
}: {
  asset: Asset;
  compact?: boolean;
  width?: number;
}) {
  const quote = useQuote(asset.ticker);
  const last = quote?.last ?? asset.price * 1e6;
  const { points, path } = plot(
    [...(quote?.spark?.length ? quote.spark : [last]), last],
    compact ? 43 : width,
    40,
    4,
  );
  return (
    <Svg width={width} height={40}>
      <Line
        x2={width}
        y1={points[0].y}
        y2={points[0].y}
        stroke="#a9b3b9"
        strokeDasharray="1.4 3"
        strokeWidth={1.4}
      />
      <Path
        d={path}
        strokeWidth={width > 96 ? 1.6 : 1.15}
        stroke={asset.change >= 0 ? green : orange}
        fill="none"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Chart({
  portfolio,
  item,
  onBreakdown,
}: {
  portfolio: PortfolioStore;
  item: Account | Asset;
  onBreakdown?: () => void;
}) {
  const [range, setRange] = useState<Period>('1D');
  const [index, setIndex] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [settings, setSettings] = useState(false);
  const [baseline, setBaseline] = useState(true);
  const { width: screen, height: vh } = useWindowDimensions();
  const wide = screen >= 900;
  const height = Math.max(200, Math.min(340, vh * (wide ? 0.33 : 0.37)));
  const reduced = useReducedMotion();
  const [candles, showCandles] = useState(false);
  const [playing, play] = useState(false);
  const [compare, setCompare] = useState(false);
  const symbol = typeof item === 'string' ? undefined : item.ticker;
  const { points: samples, error, quote } = useChart(portfolio, range, symbol);
  const values = samples.map((p) => p.value);
  const { path, points } = useMemo(
    () => plot(values, Math.max(0, width - 12), height, 32),
    [height, values, width],
  );
  const last = values.length - 1;
  const current = Math.min(index ?? last, last);
  // Preserve the same fully opaque text node across ticks, even if the UI
  // thread drops frames. Scrubbing should track the finger without easing.
  const displayValue = money(values[current]);
  const previous = useRef(values[current]);
  const offset = useSharedValue(0);
  const currentValue = values[current];
  useEffect(() => {
    const prior = previous.current;
    previous.current = currentValue;
    if (reduced || index !== null || money(prior) === displayValue) {
      offset.set(0);
      return;
    }
    offset.set(currentValue > prior ? 2 : -2);
    offset.set(withTiming(0, { duration: 160, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
  }, [currentValue, displayValue, index, offset, reduced]);
  const priceMotion = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const point = points[current];
  const start = samples[0],
    end = samples[current];
  const base = range === '1D' && quote ? quote.previous / 1e6 : start.value;
  const delta = end.value - base - (end.flow - start.flow);
  const change = quote
    ? base
      ? (100 * delta) / base
      : 0
    : start.performance
      ? 100 * (end.performance / start.performance - 1)
      : 0;
  const color = delta >= 0 ? green : orange;
  const label =
    index === null
      ? periodLabel(range)
      : new Date(end.time).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });
  const bars = samples.flatMap((p) => (p.bar ? [p.bar] : []));
  const low = Math.min(...bars.map((b) => b.low)),
    high = Math.max(...bars.map((b) => b.high));
  const y = (n: number) =>
    high === low ? height / 2 : 32 + ((high - n) / (high - low)) * (height - 64);
  const market = portfolio.market!;
  const status = quote ?? market.quotes[item === 'Crypto' ? 'BTC' : 'NVDA'];
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (current >= last - 1) play(false);
      setIndex(Math.min(last, current + 1));
    }, 400);
    return () => clearTimeout(timer);
  }, [current, last, playing]);
  function inspect(x: number) {
    if (!Number.isFinite(x)) return;
    setIndex(Math.max(0, Math.min(last, Math.round(((x - 6) * last) / Math.max(1, width - 12)))));
  }
  const reset = () => {
    play(false);
    setIndex(null);
  };
  const web =
    Platform.OS === 'web'
      ? {
          tabIndex: 0 as const,
          onKeyDown: (event: { nativeEvent: { key: string }; preventDefault: () => void }) => {
            if (event.nativeEvent.key === 'Escape') reset();
            if (event.nativeEvent.key === 'ArrowLeft' || event.nativeEvent.key === 'ArrowRight') {
              event.preventDefault();
              setIndex(
                Math.max(
                  0,
                  Math.min(last, current + (event.nativeEvent.key === 'ArrowLeft' ? -1 : 1)),
                ),
              );
            }
          },
          onBlur: reset,
          onPointerMove: (event: { nativeEvent: { offsetX: number } }) =>
            inspect(event.nativeEvent.offsetX),
          onPointerLeave: reset,
        }
      : {};
  return (
    <View>
      <View style={s.row}>
        <Animated.Text
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.value, priceMotion, { fontSize: wide ? 42 : screen < 365 ? 24 : 32 }]}
        >
          {displayValue}
        </Animated.Text>
        {onBreakdown && (
          <Pressable accessibilityRole="button" onPress={onBreakdown} style={s.badge}>
            <Text style={s.tag}>Breakdown</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.delta}>
        <Arrow
          direction={delta >= 0 ? 'up' : 'down'}
          color={delta >= 0 ? green : orange}
          size={16}
        />
        <Text style={{ fontWeight: '600', color: delta >= 0 ? green : orange }}>
          {money(Math.abs(delta))} ({Math.abs(change).toFixed(2)}%)
        </Text>
        <Text style={{ color: '#171919' }}>{label}</Text>
      </View>
      <View style={[s.row, { marginTop: 7, flexWrap: 'wrap' }]}>
        <Text style={s.note}>
          Paper trading
          {market.source === 'replay' ? ' · Replay' : market.source === 'alpaca' ? ' · Alpaca' : ''}
          {' · '}
          {status.stale ? 'Quotes stale' : status.openNow ? 'Market open' : 'Market closed'}
          {market.source === 'replay' ? ' · ' + new Date(market.clock).toLocaleString() : ''}
        </Text>
        {quote ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => showCandles(!candles)}>
            <Text style={s.bold}>{candles ? 'Line' : 'Candles'}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setCompare(!compare)}>
            <Text style={s.bold}>
              {compare
                ? 'VOO ' + percent((end.benchmark / start.benchmark - 1) * 100)
                : 'Compare VOO'}
            </Text>
          </Pressable>
        )}
      </View>
      {!!error && <Text style={s.note}>{error}</Text>}
      {candles && end.bar && (
        <Text style={s.note}>
          O {money(end.bar.open / 1e6)} · H {money(end.bar.high / 1e6)} · L{' '}
          {money(end.bar.low / 1e6)} · Vol {end.bar.volume.toLocaleString()}
        </Text>
      )}
      <View
        {...web}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={typeof item === 'string' ? 'Portfolio chart' : item.ticker + ' chart'}
        accessibilityValue={{
          min: 0,
          max: last,
          now: current,
          text: money(values[current]) + ' ' + label,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          setIndex(
            Math.min(
              last,
              Math.max(0, current + (nativeEvent.actionName === 'increment' ? 1 : -1)),
            ),
          )
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[
          { height },
          !wide && { marginHorizontal: -24 },
          Platform.OS === 'web' && styles.interactive,
        ]}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => inspect(e.nativeEvent.locationX)}
        onResponderMove={(e) => inspect(e.nativeEvent.locationX)}
        onResponderRelease={reset}
        onResponderTerminate={reset}
      >
        {width > 0 && (
          <View pointerEvents="none" style={{ overflow: 'hidden' }}>
            <Slide fill={false} index={periods.indexOf(range)}>
              <Svg width={width} height={height}>
                {baseline && !candles && (
                  <Line
                    x2={width}
                    y1={points[0].y}
                    y2={points[0].y}
                    stroke="#9ca7ac"
                    strokeDasharray="1 5"
                    strokeWidth={1.5}
                  />
                )}
                {candles
                  ? bars.map((b, i) => {
                      const x = points[i].x + 6,
                        stroke = b.close >= b.open ? green : orange;
                      return (
                        <Line
                          key={i}
                          x1={x}
                          x2={x}
                          y1={y(b.high)}
                          y2={y(b.low)}
                          stroke={stroke}
                          strokeWidth={1}
                        />
                      );
                    })
                  : null}
                {candles ? (
                  bars.map((b, i) => {
                    const x = points[i].x + 6,
                      stroke = b.close >= b.open ? green : orange;
                    return (
                      <Line
                        key={i}
                        x1={x}
                        x2={x}
                        y1={y(b.open)}
                        y2={y(b.close) + (b.open === b.close ? 1 : 0)}
                        stroke={stroke}
                        strokeWidth={Math.min(10, Math.max(1, (width / bars.length) * 0.62))}
                      />
                    );
                  })
                ) : (
                  <Path
                    transform="translate(6 0)"
                    d={path}
                    strokeWidth={wide ? 2.2 : 1.9}
                    fill="none"
                    stroke={color}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {index !== null && (
                  <Line
                    x1={point.x + 6}
                    x2={point.x + 6}
                    y2={height}
                    stroke={muted}
                    strokeWidth={1}
                  />
                )}
                <Circle
                  cx={point.x + 6}
                  cy={candles && end.bar ? y(end.bar.close) : point.y}
                  r={12}
                  fill={color}
                  opacity={0.12}
                />
                <Circle
                  cx={point.x + 6}
                  cy={candles && end.bar ? y(end.bar.close) : point.y}
                  r={4}
                  fill={color}
                />
              </Svg>
            </Slide>
          </View>
        )}
      </View>
      <View style={styles.ranges}>
        {periods.map((p) => (
          <Pressable
            key={p}
            accessibilityRole="button"
            accessibilityState={{ selected: p === range }}
            style={styles.range}
            onPress={() => {
              setRange(p);
              reset();
            }}
          >
            <Text
              style={[
                styles.rangeLabel,
                { color },
                range === p && { backgroundColor: color, color: 'white' },
              ]}
            >
              {p}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chart settings"
          style={styles.range}
          onPress={() => setSettings(true)}
        >
          <Icon name="settings" size={19} color={color} />
        </Pressable>
      </View>
      {last > 1 && (
        <View style={[s.row, { marginVertical: 10 }]}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              if (playing) play(false);
              else {
                if (current === last) setIndex(0);
                play(true);
              }
            }}
          >
            <Text style={s.bold}>{playing ? 'Pause' : 'Replay chart'}</Text>
          </Pressable>
          {index !== null && (
            <Pressable accessibilityRole="button" onPress={reset}>
              <Text style={s.note}>Return to latest</Text>
            </Pressable>
          )}
        </View>
      )}
      {settings && (
        <Sheet title="Chart settings" close={() => setSettings(false)}>
          <Row
            label="Starting value line"
            value={baseline ? 'On' : 'Off'}
            action={() => setBaseline(!baseline)}
          />
          <Text style={s.note}>
            The dotted line marks the starting value for the selected period. Drag across the chart
            to inspect a point.
          </Text>
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  value: {
    color: '#040505',
    fontWeight: '500',
    letterSpacing: -1.35,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  delta: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 7,
    minHeight: 22,
  },
  interactive: { cursor: 'crosshair', touchAction: 'pan-y', userSelect: 'none' },
  ranges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  range: { minHeight: 44, justifyContent: 'center', alignItems: 'center', minWidth: 31 },
  rangeLabel: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
    overflow: 'hidden',
  },
});
