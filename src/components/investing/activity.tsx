import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { Command, Rule, Ticket, Transaction } from '../../trading/types';
import { priceLabel } from '../../trading/math';
import { money } from './market';
import { formatShares, type Book } from './trading';
import { requestKey, type PortfolioStore } from './use-portfolio';
import { Row, s, green, line } from './ui';

const date = (n: number) =>
  new Date(n).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
type Page = {
  ticket?: Ticket;
  orders: Ticket[];
  transactions: Transaction[];
  legacy: Book['recent'];
};
type Props = { portfolio: PortfolioStore };

function useAction({ send }: PortfolioStore) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef({ key: '', payload: '', inFlight: false });
  async function run(c: Command, success?: () => void) {
    if (attempt.current.inFlight) return;
    const payload = JSON.stringify(c);
    const key = payload === attempt.current.payload ? attempt.current.key : requestKey();
    attempt.current = { key, payload, inFlight: true };
    setBusy(true);
    setError('');
    try {
      await send(c, key);
      attempt.current.payload = '';
      success?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      attempt.current.inFlight = false;
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    feedback: error ? (
      <Text accessibilityRole="alert" style={s.note}>
        {error}
      </Text>
    ) : null,
  };
}

export function Activity({ portfolio }: Props) {
  const { query, book } = portfolio;
  const [selected, select] = useState<Ticket>();
  const [offset, page] = useState(0);
  const [data, setData] = useState<Page>();
  const [error, setError] = useState('');
  const { run, busy, feedback } = useAction(portfolio);
  const id = selected?.id;
  useEffect(() => {
    let current = true;
    query<Page>('type=history&offset=' + offset + (id ? '&orderId=' + id : ''))
      .then((result) => {
        if (current) {
          setData(result);
          setError('');
        }
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [offset, id, query, book.revision]);
  function go(next: number, ticket?: Ticket) {
    select(ticket);
    page(next);
    setData(undefined);
    setError('');
  }
  const ticket = book.pending.find((o) => o.id === id) ?? data?.ticket ?? selected;
  const more = data && (data.transactions.length === 25 || (!ticket && data.orders.length === 25));
  const orders =
    offset === 0
      ? [
          ...book.pending,
          ...(data?.orders ?? []).filter((o) => !book.pending.some((p) => p.id === o.id)),
        ]
      : (data?.orders ?? []);
  return (
    <>
      <Text style={s.note}>{book.account} · Demo account</Text>
      {feedback}
      {ticket ? (
        <>
          <Row label="All activity" action={() => go(0)} />
          <Text style={s.heading}>
            {ticket.side} {ticket.symbol} · {ticket.status}
          </Text>
          <Text selectable style={s.note}>
            {date(ticket.created)} · {ticket.id}
          </Text>
          <Row
            label={ticket.limit ? 'Limit ' + priceLabel(ticket.price) : 'Market'}
            value={ticket.tif}
          />
          <Row
            label="Requested"
            value={
              ticket.mode === 'Dollars' ? money(Number(ticket.input)) : ticket.input + ' shares'
            }
          />
          <Row
            label="Filled"
            value={formatShares(ticket.filled) + ' · ' + money(ticket.amount / 100)}
          />
          {!!ticket.reason && <Text style={s.note}>{ticket.reason}</Text>}
          {book.pending.some((o) => o.id === ticket.id) && (
            <>
              <Row
                label="Reserved"
                value={
                  ticket.side === 'Buy'
                    ? money(ticket.reserve / 100)
                    : formatShares(ticket.remaining) + ' shares'
                }
              />
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                style={s.button}
                onPress={() => run({ type: 'cancel', id: ticket.id }, () => go(0))}
              >
                <Text style={s.buttonLabel}>Cancel order</Text>
              </Pressable>
            </>
          )}
        </>
      ) : (
        <>
          <Text style={s.heading}>Orders</Text>
          {data && !orders.length && <Text style={s.note}>No orders on this page.</Text>}
          {orders.map((o) => (
            <Row
              key={o.id}
              label={o.side + ' ' + o.symbol + ' · ' + (o.limit ? 'Limit' : 'Market')}
              value={o.status}
              action={() => go(0, o)}
            />
          ))}
        </>
      )}
      <Text style={s.heading}>{ticket ? 'Fills' : 'Transactions'}</Text>
      {!data && <Text style={s.note}>{error || 'Loading activity…'}</Text>}
      {data && !data.transactions.length && (
        <Text style={s.note}>No transactions on this page.</Text>
      )}
      {data?.transactions.map((e) => (
        <View key={e.id} style={{ gap: 5 }}>
          <View style={s.row}>
            <Text style={s.bold}>
              {e.kind} {e.symbol}
            </Text>
            <Text style={s.text}>{money(e.cash / 100)}</Text>
          </View>
          <Text style={s.note}>
            {date(e.time)}
            {e.price ? ' · ' + formatShares(Math.abs(e.units)) + ' at ' + priceLabel(e.price) : ''}
            {e.kind === 'Sell' ? ' · Realized ' + money(-e.income / 100) : ''}
          </Text>
        </View>
      ))}
      {!ticket && !!data?.legacy.length && <Text style={s.heading}>Imported trades</Text>}
      {!ticket &&
        data?.legacy.map((e, i) => (
          <Row
            key={i}
            label={e.side + ' ' + e.symbol + ' · ' + date(e.time)}
            value={money(e.amount / 100)}
          />
        ))}
      {!!offset && <Row label="Newer" action={() => go(offset - 25, selected)} />}
      {more && <Row label="Older" action={() => go(offset + 25, selected)} />}
    </>
  );
}

export function Controls({
  portfolio,
  symbol,
  cash = false,
}: Props & { symbol?: string; cash?: boolean }) {
  const [kind, choose] = useState<Rule['kind'] | 'deposit' | 'withdraw'>(
    cash ? 'deposit' : 'Above',
  );
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, run, feedback } = useAction(portfolio);
  const options = cash
    ? (['deposit', 'withdraw'] as const)
    : (['Above', 'Below', 'Daily', 'Weekly'] as const);
  const alert = kind === 'Above' || kind === 'Below';
  function save() {
    const command: Command =
      kind === 'deposit' || kind === 'withdraw'
        ? { type: kind, input }
        : { type: 'rule', kind, input, symbol: symbol! };
    void run(command, () => {
      setInput('');
      setNotice(
        cash
          ? 'Cash balance updated.'
          : alert
            ? 'Price alert created.'
            : 'Recurring buy scheduled.',
      );
    });
  }
  return (
    <>
      {feedback}
      {(symbol || cash) && (
        <>
          <Text style={s.note}>
            {cash
              ? 'No money moves to or from a bank.'
              : symbol + (alert ? ' · In-app price alert' : ' · Recurring buy with demo funds')}
          </Text>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {options.map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: k === kind }}
                onPress={() => {
                  choose(k);
                  setInput('');
                  setNotice('');
                }}
                style={{
                  padding: 12,
                  borderRadius: 22,
                  backgroundColor: kind === k ? green : '#f3f5f6',
                }}
              >
                <Text style={[s.bold, { textTransform: 'capitalize' }]}>{k}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel={alert ? 'Target price' : 'Amount in dollars'}
            keyboardType="decimal-pad"
            style={[s.text, { borderWidth: 1, borderColor: line, borderRadius: 12, padding: 14 }]}
            placeholder={alert ? 'Target price ($)' : 'Amount ($)'}
            maxLength={20}
            value={input}
            onChangeText={setInput}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy || !input}
            style={[s.button, { opacity: busy || !input?.length ? 0.5 : 1 }]}
            onPress={save}
          >
            <Text style={s.buttonLabel}>
              {cash
                ? kind === 'deposit'
                  ? 'Deposit cash'
                  : 'Withdraw cash'
                : alert
                  ? 'Create alert'
                  : 'Schedule ' + kind.toLowerCase() + ' buy'}
            </Text>
          </Pressable>
          {!!notice && <Text style={s.note}>{notice}</Text>}
        </>
      )}
      {!cash && (
        <>
          <Text style={s.heading}>Alerts & schedules</Text>
          {!portfolio.book.rules.length && (
            <Text style={s.note}>Choose an investment to set an alert or schedule a purchase.</Text>
          )}
          {portfolio.book.rules.map((r) => (
            <View key={r.id}>
              <Row
                label={
                  r.symbol +
                  ' · ' +
                  r.kind +
                  ' ' +
                  (r.next ? money(r.value / 100) : priceLabel(r.value))
                }
                value="Remove"
                action={() => run({ type: 'remove', id: r.id })}
              />
              <Text style={s.note}>
                {r.triggered
                  ? 'Reached ' + date(r.triggered)
                  : r.next
                    ? 'Next open session from ' + date(r.next)
                    : 'Watching price'}
              </Text>
            </View>
          ))}
        </>
      )}
    </>
  );
}
