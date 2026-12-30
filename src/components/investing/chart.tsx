import { Slide } from '@/components/slide';
import { Arrow } from '@/components/arrow';
import { useMemo, useState } from 'react';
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
  sampleLabel,
  series,
} from './market';
import { green, Icon, muted, orange, Row, s, Sheet } from './ui';

export function Sparkline({ asset, compact = false }: { asset: Asset; compact?: boolean }) {
  const { points, path } = plot(series(asset, '1D', 42), compact ? 43 : 96, 40, 4);
  return (
    <Svg width={96} height={40}>
      <Line
        x2={96}
        y1={points[0].y}
        y2={points[0].y}
        stroke="#a9b3b9"
        strokeDasharray="1.4 3"
        strokeWidth={1.4}
      />
      <Path
        d={path}
        strokeWidth={1.15}
        stroke={asset.change >= 0 ? green : orange}
        fill="none"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Chart({ item, onBreakdown }: { item: Account | Asset; onBreakdown?: () => void }) {
  const [range, setRange] = useState<Period>('1D');
  const [index, setIndex] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [settings, setSettings] = useState(false);
  const [baseline, setBaseline] = useState(true);
  const { width: screen, height: vh } = useWindowDimensions();
  const wide = screen >= 900;
  const height = onBreakdown ? Math.max(200, Math.min(340, vh * (wide ? 0.33 : 0.37))) : 175;
  const values = useMemo(() => series(item, range), [item, range]);
  const { path, points } = useMemo(
    () => plot(values, Math.max(0, width - 12), height, 32),
    [height, values, width],
  );
  const last = values.length - 1;
  const current = index ?? last;
  const point = points[current];
  const delta = values[current] - values[0];
  const color = values[last] >= values[0] ? green : orange;
  const label = index === null ? periodLabel(range) : sampleLabel(range, index, values.length);
  function inspect(x: number) {
    if (!Number.isFinite(x)) return;
    setIndex(Math.max(0, Math.min(last, Math.round(((x - 6) * last) / Math.max(1, width - 12)))));
  }
  const reset = () => setIndex(null);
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
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.value, { fontSize: wide ? 42 : screen < 365 ? 24 : 32 }]}
        >
          {money(values[current])}
        </Text>
        {onBreakdown && (
          <Pressable accessibilityRole="button" onPress={onBreakdown} style={styles.badge}>
            <Text style={styles.tag}>Paper trading</Text>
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
          {money(Math.abs(delta))} ({Math.abs((delta / values[0]) * 100).toFixed(2)}%)
        </Text>
        <Text style={{ color: '#171919' }}>{label}</Text>
      </View>
      <View
        {...web}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Portfolio chart"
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
          !wide && onBreakdown && { marginHorizontal: -24 },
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
                {baseline && (
                  <Line
                    x2={width}
                    y1={points[0].y}
                    y2={points[0].y}
                    stroke="#9ca7ac"
                    strokeDasharray="1 5"
                    strokeWidth={1.5}
                  />
                )}
                <Path
                  transform="translate(6 0)"
                  d={path}
                  strokeWidth={wide ? 2.2 : 1.9}
                  fill="none"
                  stroke={color}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {index !== null && (
                  <Line
                    x1={point.x + 6}
                    x2={point.x + 6}
                    y2={height}
                    stroke={muted}
                    strokeWidth={1}
                  />
                )}
                <Circle cx={point.x + 6} cy={point.y} r={12} fill={color} opacity={0.12} />
                <Circle cx={point.x + 6} cy={point.y} r={4} fill={color} />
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
  badge: {
    borderRadius: 30,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: '#ffda81',
    backgroundImage: 'linear-gradient(110deg,#ffc65c,#ffe7ac)',
  },
  tag: { fontSize: 12, color: '#211802', fontWeight: '700' },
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
