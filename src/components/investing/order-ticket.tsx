import CircleCheck from 'lucide-react-native/icons/circle-check';
import { useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { Reveal } from '@/components/reveal';
import { Slide } from '@/components/slide';
import { type Account, type Asset, money } from './market';
import { formatShares, mark, review, shares, type Order } from './trading';
import { green, line, muted, orange, s } from './ui';
import type { usePortfolio } from './use-portfolio';

type Props = {
  asset: Asset;
  account: Account;
  portfolio: ReturnType<typeof usePortfolio>;
  onDone?: () => void;
};
type Preview = Exclude<ReturnType<typeof review>, { error: string }> & { revision: number };

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.note}>{label}</Text>
      <Text style={[s.text, styles.number]}>{value}</Text>
    </View>
  );
}

const initial: Order = { side: 'Buy', mode: 'Dollars', input: '' };

export function OrderTicket({ asset, account, portfolio, onDone }: Props) {
  const { book, warning, submit } = portfolio;
  const [order, setOrder] = useState(initial);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [filled, setFilled] = useState(false);
  const [error, setError] = useState('');
  const { side, mode, input } = order;
  const { ticker, price } = asset;
  const { height } = useWindowDimensions();
  const color = asset.change >= 0 ? green : orange;
  const buying = side === 'Buy';
  const dollars = mode === 'Dollars';
  const quantity = asset.crypto ? 'Units' : 'Shares';
  const held = book.positions[ticker]?.units ?? 0;
  const available = buying ? book.cash : mark(asset, held);
  const quote = review(book, asset, order);
  const invalid = 'error' in quote;
  const message = warning || error || (invalid && (input || (!buying && !held)) ? quote.error : '');
  const blocked = invalid || !!warning;
  const estimate = dollars
    ? formatShares(invalid ? 0 : quote.units)
    : money(invalid ? 0 : quote.amount / 100);

  function edit(next: Order) {
    setError('');
    setPreview(null);
    setOrder(next);
  }

  function applyMaximum() {
    const max = { side, mode: 'Dollars', input: (available / 100).toFixed(2) } as const;
    const limit = review(book, asset, max);
    edit(
      !dollars && !('error' in limit) ? { ...order, input: shares(limit.units).toFixed(8) } : max,
    );
  }

  function confirm() {
    if (!preview || filled) return;
    try {
      submit(asset, order, preview.revision);
      setFilled(true);
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : 'Order failed. Please review and try again.');
    }
  }

  function finish() {
    if (onDone) return onDone();
    edit(initial);
    setFilled(false);
  }

  return (
    <Reveal visible>
      <Slide index={filled ? 3 : preview ? 2 : buying ? 0 : 1} fill={false}>
        <View style={{ gap: height < 700 ? 12 : 19 }}>
          {preview ? (
            <>
              {filled && <CircleCheck size={42} color={green} />}
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.heading}>
                {filled ? 'Order filled' : 'Review order'}
              </Text>
              <Text style={s.text}>
                {filled ? (buying ? 'You bought ' : 'You sold ') : side + ' '}
                {formatShares(preview.units)}{' '}
                {asset.crypto
                  ? ticker
                  : (shares(preview.units) === 1 ? 'share of ' : 'shares of ') + ticker}{' '}
                for {money(preview.amount / 100)}.
              </Text>
              <Detail label="Account" value={account} />
              <Detail label={filled ? 'Fill price' : 'Market price'} value={money(price)} />
              <Detail
                label={buying ? 'Total cost' : 'Total credit'}
                value={money(preview.amount / 100)}
              />
              <Detail label="Buying power after" value={money(preview.cashAfter / 100)} />
              <Text style={s.note}>
                {filled
                  ? 'Your paper portfolio has been updated.'
                  : 'This paper order will fill immediately at the displayed price.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={filled ? finish : confirm}
                style={[s.button, { backgroundColor: color }]}
              >
                <Text style={styles.action}>
                  {filled ? 'Done' : 'Submit ' + side.toLowerCase()}
                </Text>
              </Pressable>
              {!filled && (
                <Pressable
                  accessibilityRole="button"
                  style={styles.edit}
                  onPress={() => edit(order)}
                >
                  <Text style={[s.text, s.bold]}>Edit order</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              <View style={styles.tabs}>
                {(['Buy', 'Sell'] as const).map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: value === side }}
                    onPress={() => {
                      if (value !== side) edit({ ...order, side: value, input: '' });
                    }}
                    style={[styles.tab, value === side && { borderBottomColor: color }]}
                  >
                    <Text style={[s.text, s.bold, value !== side && { color: muted }]}>
                      {value} {ticker}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Detail label="Account" value={account} />
              <View style={s.row}>
                <Text style={s.note}>{buying ? 'Buy in' : 'Sell in'}</Text>
                <View style={styles.toggle}>
                  {(['Dollars', 'Shares'] as const).map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: value === mode }}
                      style={[styles.choice, mode === value && styles.selected]}
                      onPress={() => {
                        if (value !== mode) edit({ ...order, mode: value, input: '' });
                      }}
                    >
                      <Text style={s.bold}>{value === 'Shares' ? quantity : value}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={s.row}>
                <Text style={s.text}>{dollars ? 'Amount' : quantity}</Text>
                <TextInput
                  accessibilityLabel={
                    dollars ? 'Dollar amount' : quantity + ' to ' + side.toLowerCase()
                  }
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  placeholder={dollars ? '$0.00' : '0'}
                  placeholderTextColor={muted}
                  value={input}
                  maxLength={20}
                  onChangeText={(input) => edit({ ...order, input })}
                  style={styles.input}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(dollars ? [25, 100, 500] : asset.crypto ? [0.001, 0.01, 0.1] : [1, 5, 10]).map(
                  (value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      style={styles.shortcut}
                      onPress={() => edit({ ...order, input: String(value) })}
                    >
                      <Text style={s.bold}>
                        {dollars && '$'}
                        {value}
                      </Text>
                    </Pressable>
                  ),
                )}
                <Pressable
                  accessibilityRole="button"
                  style={styles.shortcut}
                  onPress={applyMaximum}
                >
                  <Text style={s.bold}>{buying ? 'Max' : 'Sell all'}</Text>
                </Pressable>
              </View>
              <Detail label="Market price" value={money(price)} />
              <View style={{ paddingTop: 16, borderTopWidth: 1, borderTopColor: line }}>
                <Detail
                  label={
                    dollars
                      ? 'Est. ' + quantity.toLowerCase()
                      : buying
                        ? 'Estimated cost'
                        : 'Estimated credit'
                  }
                  value={estimate}
                />
              </View>
              {!!message && (
                <Text accessibilityRole="alert" style={[s.note, { color: '#ac3500' }]}>
                  {message}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={blocked}
                accessibilityState={{ disabled: blocked }}
                style={[s.button, { backgroundColor: blocked ? '#edf0f1' : color }]}
                onPress={() => {
                  if (invalid) return;
                  Keyboard.dismiss();
                  setPreview({ ...quote, revision: book.revision });
                }}
              >
                <Text style={[styles.action, blocked && { color: muted }]}>Review order</Text>
              </Pressable>
              <Text style={[s.note, { textAlign: 'center' }]}>
                {buying
                  ? money(book.cash / 100) + ' buying power'
                  : formatShares(held) + ' ' + (asset.crypto ? ticker : 'shares') + ' available'}
              </Text>
            </>
          )}
        </View>
      </Slide>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: line },
  tab: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: 12,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  number: { fontWeight: '500', fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  input: {
    backgroundColor: '#f4f6f7',
    textAlign: 'right',
    color: '#080909',
    fontSize: 18,
    padding: 12,
    borderRadius: 8,
    width: '64%',
    fontVariant: ['tabular-nums'],
  },
  toggle: { flexDirection: 'row', padding: 3, borderRadius: 32, backgroundColor: '#f4f6f7' },
  choice: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: 22 },
  selected: { backgroundColor: 'white', boxShadow: '0 1px 4px #00000015' },
  shortcut: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    minHeight: 39,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: line,
  },
  action: { color: '#07100b', fontWeight: '600', fontSize: 16 },
  edit: { alignItems: 'center', justifyContent: 'center', minHeight: 42 },
});
