import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { readLocal, writeLocal } from './local-data';
import type { Account, Asset } from './market';
import { fillOrder, initialBook, restoreBook, type Order } from './trading';

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (Platform.OS === 'web') window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    if (Platform.OS === 'web') window.removeEventListener('storage', listener);
  };
}

export function usePortfolio(userId: string, account: Account) {
  const key = 'paper.v1.' + userId + '.' + account.replace(' ', '-');
  const read = useCallback(() => {
    try {
      return readLocal(key);
    } catch {
      return undefined;
    }
  }, [key]);
  const saved = useSyncExternalStore(subscribe, read, () => null);
  const { book, warning } = useMemo(() => {
    try {
      if (saved === undefined) throw new Error('Storage unavailable');
      return { book: restoreBook(account, saved), warning: '' };
    } catch {
      return {
        book: initialBook(account),
        warning:
          'Your saved portfolio couldn’t load. Starting balances are shown and trading is paused.',
      };
    }
  }, [account, saved]);

  function submit(asset: Asset, order: Order, revision: number) {
    if (warning || !!asset.crypto !== (account === 'Crypto'))
      throw new Error('Trading is unavailable for this account.');
    if (revision !== book.revision || read() !== saved) {
      for (const listener of listeners) listener();
      throw new Error('Your balance changed. Review the order again.');
    }
    const next = fillOrder(book, asset, order, Date.now());
    try {
      writeLocal(key, JSON.stringify(next));
    } catch {
      throw new Error('Couldn’t save this order. Check device storage and try again.');
    }
    for (const listener of listeners) listener();
    return next.recent[0];
  }
  return { book, warning, submit };
}
