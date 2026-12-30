import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { fetch } from 'expo/fetch';
import { authClient, apiOrigin } from '@/lib/auth-client';
import { readLocal } from './local-data';
import { type Account, type Asset } from './market';
import { buyingPower, equity } from '../../trading/engine';
import type { AccountView, Command, Frame, Quote, Result } from '../../trading/types';

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
let frame: Frame | undefined;
function emit() {
  for (const listener of listeners) listener();
}
const empty = () => undefined;
export function useQuote(symbol: string) {
  return useSyncExternalStore(subscribe, () => frame?.quotes[symbol], empty);
}
export function useFrame() {
  return useSyncExternalStore(subscribe, () => frame, empty);
}
export function marked(asset: Asset, q?: Quote): Asset {
  return q ? { ...asset, price: q.last / 1e6, change: (q.last / q.previous - 1) * 100 } : asset;
}
export const requestKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  [Date.now(), Math.random().toString(36).slice(2), Math.random().toString(36).slice(2)].join('-');

function createStore(owner: string, account: Account) {
  let state: AccountView | undefined;
  let ticks: { time: number; value: number; benchmark: number }[] = [];
  let warning = 'Connecting to your portfolio…';
  let notice = '';
  async function request(query: string, signal: AbortSignal, body?: object) {
    const headers: Record<string, string> = { 'x-paper-user': owner };
    if (body) headers['Content-Type'] = 'application/json';
    if (Platform.OS !== 'web') headers.Cookie = await authClient.getCookie();
    const response = await fetch(apiOrigin + '/api/paper' + query, {
      signal,
      headers,
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      credentials: Platform.OS === 'web' ? 'include' : 'omit',
    });
    if (response.status === 401) {
      state = undefined;
      ticks = [];
      warning = 'Session expired. Sign in again to continue.';
      emit();
    }
    if (!response.ok)
      throw Error((await response.json()).error || 'Could not load your portfolio.');
    return response;
  }
  async function json<T>(query: string, body?: object): Promise<T> {
    const c = new AbortController();
    const timeout = setTimeout(() => c.abort(), 12000);
    try {
      return await (await request(query, c.signal, body)).json();
    } finally {
      clearTimeout(timeout);
    }
  }
  async function refresh(command?: Command, key: string = requestKey()) {
    let legacy: string | null = null;
    if (!state && !command) {
      try {
        legacy = readLocal('paper.v1.' + owner + '.' + account.replace(' ', '-'));
      } catch {
        throw Error('Can’t check for a saved portfolio. Enable device storage to continue.');
      }
    }
    const result = await json<Result>('', {
      account,
      compact: true,
      legacy,
      action: command ? { command, key } : undefined,
    });
    if (!state && legacy && !result.state.imported)
      notice =
        'An existing server portfolio is open. Your older device copy has been kept separately.';
    if (!state || result.state.revision >= state.revision) {
      if (state && state.capital !== result.state.capital) ticks = [];
      state = result.state;
      emit();
    }
    return result.receipt;
  }
  const query = <T>(params: string) =>
    json<T>('?account=' + encodeURIComponent(account) + '&' + params);
  function start() {
    let done = false,
      controller: AbortController,
      retry: ReturnType<typeof setTimeout>,
      backoff = 500;
    async function stream() {
      controller = new AbortController();
      let timer = setTimeout(() => controller.abort(), 15000);
      try {
        if (!state) await refresh();
        if (done) return;
        const response = await request(
          '?type=stream&account=' + encodeURIComponent(account),
          controller.signal,
        );
        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let pending = '';
        while (!done) {
          const part = await reader.read();
          if (part.done) break;
          clearTimeout(timer);
          timer = setTimeout(() => controller.abort(), 8000);
          pending += decoder.decode(part.value, { stream: true });
          const chunks = pending.split('\n\n');
          pending = chunks.pop()!;
          const line = chunks.at(-1);
          if (!line || done) continue;
          const update: { frame: Frame; revision: number } = JSON.parse(line.slice(6));
          if (!state || update.revision > state.revision) await refresh();
          if (done) return;
          if (!frame || frame.time <= update.frame.time) {
            for (const [symbol, q] of Object.entries(update.frame.quotes)) {
              const old = frame?.quotes[symbol];
              if (
                old &&
                old.time === q.time &&
                old.last === q.last &&
                old.bid === q.bid &&
                old.ask === q.ask &&
                old.expires === q.expires &&
                old.open === q.open &&
                old.previous === q.previous &&
                old.high === q.high &&
                old.low === q.low &&
                old.volume === q.volume &&
                old.stale === q.stale &&
                old.openNow === q.openNow
              )
                update.frame.quotes[symbol] = old;
            }
            frame = update.frame;
          }
          if (state && frame && !frame.paused && ticks.at(-1)?.time !== frame.time) {
            ticks = [
              ...ticks.slice(-89),
              {
                time: frame.time,
                value: equity(state, frame.quotes) / 100,
                benchmark: frame.quotes.VOO.last,
              },
            ];
          }
          warning = Object.values(update.frame.quotes).every((q) => q.stale)
            ? 'Market paused · last known prices shown.'
            : '';
          backoff = 500;
          emit();
        }
        if (!done) retry = setTimeout(stream, 100);
      } catch (error) {
        if (done) return;
        warning = (error instanceof Error ? error.message : 'Connection lost.') + ' Reconnecting…';
        emit();
        retry = setTimeout(stream, backoff);
        backoff = Math.min(15000, backoff * 2);
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    }
    void stream();
    return () => {
      done = true;
      clearTimeout(retry);
      controller.abort();
    };
  }
  let users = 0;
  let stop: () => void;
  const store = {
    connect() {
      if (++users === 1) {
        connected.set(owner + '|' + account, store);
        stop = start();
      }
      return () => {
        if (--users === 0) {
          stop();
          connected.delete(owner + '|' + account);
        }
      };
    },
    ticks: () => ticks,
    read: () => state,
    notice: () => notice,
    warning: () => warning,
    send: refresh,
    query,
  };
  return store;
}

// Router may keep the dashboard mounted under an instrument screen.
// Share one account stream until the last consumer disconnects.
const connected = new Map<string, ReturnType<typeof createStore>>();

export function usePortfolio(userId: string, account: Account) {
  const store = useMemo(
    () => connected.get(userId + '|' + account) ?? createStore(userId, account),
    [userId, account],
  );
  useEffect(() => store.connect(), [store]);
  const state = useSyncExternalStore(subscribe, store.read, empty);
  const warning = useSyncExternalStore(subscribe, store.warning, store.warning);
  const market = useFrame();
  const ticks = useSyncExternalStore(subscribe, store.ticks, store.ticks);
  const book =
    state ??
    ({
      account,
      revision: 0,
      positions: {},
      cash: 0,
      capital: 0,
      realized: 0,
      rules: [],
      pending: [],
      orders: [],
      transactions: [],
      imported: false,
    } as AccountView);
  const ready = !!state && !!market;
  return {
    book,
    notice: store.notice(),
    ready,
    warning,
    market,
    send: store.send,
    query: store.query,
    ticks,
    power: buyingPower(book),
    balance: ready ? equity(book, market.quotes) : 0,
  };
}
export type PortfolioStore = ReturnType<typeof usePortfolio>;
