import { privateBeta } from '@/lib/beta';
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
import { formatShares, shares } from './trading';
import { available, preview as review } from '../../trading/engine';
import { priceLabel } from '../../trading/math';
import type { RequestOrder, Ticket } from '../../trading/types';
import { requestKey } from './use-portfolio';
import { green, line, muted, orange, s } from './ui';
import type { usePortfolio } from './use-portfolio';

type Props = {
  asset: Asset;
  account: Account;
  portfolio: ReturnType<typeof usePortfolio>;
  onDone?: () => void;
};
type Preview = { units: number; amount: number; price: number; cashAfter: number; key: string };

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.note}>{label}</Text>
      <Text style={[s.text, styles.number]}>{value}</Text>
    </View>
  );
}

export function OrderTicket({ asset, account, portfolio, onDone }: Props) {
  const { book, warning, market, power, send } = portfolio;
  const ticker = asset.ticker;
  const initial: RequestOrder = {
    side: 'Buy',
    mode: 'Dollars',
    input: '',
    symbol: ticker,
    limit: '',
    tif: 'Day',
  };
  const [order, setOrder] = useState(initial);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [receipt, setReceipt] = useState<Ticket>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { side, mode, input } = order;
  const { height } = useWindowDimensions();
  const color = asset.change >= 0 ? green : orange;
  const buying = side === 'Buy',
    dollars = mode === 'Dollars';
  const quantity = asset.crypto ? 'Units' : 'Shares';
  const held = available(book, ticker);
  const q = market?.quotes[ticker];
  if (!q || !portfolio.ready) return <Text style={s.note}>{warning || 'Loading quote…'}</Text>;
  const quote = review(book, order, q, market.slippage);
  const invalid = 'error' in quote;
  const message = warning || error || (invalid && (input || order.limit) ? quote.error : '');
  const blocked = invalid || !!warning;
  const estimate = dollars
    ? formatShares(invalid ? 0 : quote.units)
    : money(invalid ? 0 : quote.amount / 100);
  function edit(next: RequestOrder) {
    setError('');
    setPreview(null);
    setOrder(next);
  }
  function applyMaximum() {
    if (!buying) return edit({ ...order, mode: 'Shares', input: shares(held).toFixed(8) });
    const max = { ...order, mode: 'Dollars', input: (power / 100).toFixed(2) } as const;
    const check = review(book, max, q!, market!.slippage);
    edit(
      !dollars && !('error' in check) ? { ...order, input: shares(check.units).toFixed(8) } : max,
    );
  }
  async function confirm() {
    if (!preview || receipt || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await send({ type: 'order', order }, preview.key);
      setReceipt(result);
    } catch (e) {
      setError(
        (e instanceof Error ? e.message : 'Submission interrupted.') +
          ' Retry with this same order ID.',
      );
    } finally {
      setBusy(false);
    }
  }
  function finish() {
    if (onDone) return onDone();
    edit(initial);
    setReceipt(undefined);
  }

  return (
    <Reveal visible>
      <Slide index={receipt ? 3 : preview ? 2 : buying ? 0 : 1} fill={false}>
        <View style={{ gap: height < 700 ? 12 : 19 }}>
          {preview ? (
            <>
              {receipt?.status === 'Filled' && <CircleCheck size={42} color={green} />}
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.heading}>
                {receipt ? 'Order ' + receipt.status.toLowerCase() : 'Review order'}
              </Text>
              <Text style={s.text}>
                {side} {dollars ? money(Number(input)) : input + ' ' + quantity.toLowerCase()} of{' '}
                {ticker}
              </Text>
              <Detail label={privateBeta ? 'Paper account' : 'Account'} value={account} />
              <Detail
                label={order.limit ? 'Limit' : 'Market estimate'}
                value={priceLabel(preview.price)}
              />
              <Detail label="Duration" value={order.tif === 'Day' ? 'Day' : 'Good till canceled'} />
              {receipt ? (
                <>
                  <Detail label="Filled" value={formatShares(receipt.filled) + ' ' + ticker} />
                  <Detail
                    label={buying ? 'Paid' : 'Received'}
                    value={money(receipt.amount / 100)}
                  />
                  {!!receipt.filled && (
                    <Detail
                      label="Average fill"
                      value={money(receipt.amount / 100 / shares(receipt.filled))}
                    />
                  )}
                  <Detail label="Buying power" value={money(power / 100)} />
                  <Text selectable style={s.note}>
                    Order ID · {receipt.id}
                  </Text>
                  <Text style={s.note}>
                    {receipt.reason ??
                      (receipt.status === 'Filled'
                        ? 'Your portfolio has been updated.'
                        : 'Track or cancel this order under Activity.')}
                  </Text>
                </>
              ) : (
                <>
                  <Detail label="Estimated quantity" value={formatShares(preview.units)} />
                  <Detail
                    label={buying ? 'Estimated cost' : 'Estimated proceeds'}
                    value={money(preview.amount / 100)}
                  />
                  {buying && (
                    <Detail label="Available after hold" value={money(preview.cashAfter / 100)} />
                  )}
                  <Text style={s.note}>
                    {!q.openNow ? 'Queued until the next session. ' : ''}
                    {order.limit
                      ? 'Your order can only fill at your limit price or better.'
                      : `The estimate uses the ${buying ? 'ask' : 'bid'} price with slippage. The final price may vary.`}{' '}
                    {!buying && dollars
                      ? 'The dollar amount converts to shares at submission.'
                      : ''}
                  </Text>
                </>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={s.note}>
                  {error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={receipt ? finish : confirm}
                style={[s.button, { backgroundColor: color }]}
              >
                <Text style={styles.action}>
                  {receipt
                    ? 'Done'
                    : busy
                      ? 'Submitting…'
                      : error
                        ? 'Retry submission'
                        : 'Submit ' + side.toLowerCase()}
                </Text>
              </Pressable>
              {!receipt && !busy && !error && (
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
              <Detail label={privateBeta ? 'Paper account' : 'Account'} value={account} />
              <View style={s.row}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.shortcut}
                  onPress={() =>
                    edit({ ...order, limit: order.limit ? '' : asset.price.toFixed(2) })
                  }
                >
                  <Text style={s.bold}>{order.limit ? 'Limit' : 'Market'} ⌄</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={styles.shortcut}
                  onPress={() => edit({ ...order, tif: order.tif === 'Day' ? 'GTC' : 'Day' })}
                >
                  <Text style={s.bold}>{order.tif === 'Day' ? 'Day' : 'GTC'} ⌄</Text>
                </Pressable>
              </View>
              {!!order.limit && (
                <View style={s.row}>
                  <Text style={s.text}>Limit price</Text>
                  <TextInput
                    accessibilityLabel="Limit price"
                    keyboardType="decimal-pad"
                    style={styles.input}
                    value={order.limit.trim()}
                    onChangeText={(limit) => edit({ ...order, limit: limit || ' ' })}
                    maxLength={16}
                  />
                </View>
              )}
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
              <Detail label={buying ? 'Ask' : 'Bid'} value={priceLabel(buying ? q.ask : q.bid)} />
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
                  setPreview({ ...quote, key: requestKey() });
                }}
              >
                <Text style={[styles.action, blocked && { color: muted }]}>Review order</Text>
              </Pressable>
              <Text style={[s.note, { textAlign: 'center' }]}>
                {buying
                  ? money(power / 100) + ' buying power'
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
