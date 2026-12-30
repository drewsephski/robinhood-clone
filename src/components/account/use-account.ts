import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { authClient } from '@/lib/auth-client';

export type Action = 'beta' | 'passkey' | 'register' | 'guest' | 'dismiss' | 'logout';

function authenticate(action: Action, code: string) {
  switch (action) {
    case 'beta':
      return authClient.signIn.email({ email: 'owner@summit.invalid', password: code.trim() });
    case 'passkey':
      return authClient.signIn.passkey();
    case 'register':
      return authClient.passkey.addPasskey({ createSession: true });
    case 'guest':
      return authClient.signIn.anonymous();
    case 'logout':
      return authClient.signOut();
    case 'dismiss':
      return authClient.updateUser({ welcomeDismissed: true });
  }
}

const subscribe = () => () => {};
const supportsPasskeys = () =>
  Platform.OS === 'web' && window.isSecureContext && !!window.PublicKeyCredential;

export function useAccount() {
  const session = authClient.useSession();
  const [busy, setBusy] = useState<Action | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [delayed, setDelayed] = useState(false);
  // Wait for the session store too. Its automatic refresh can supersede refetch().
  const pending = busy === 'guest' || refreshing || session.isPending;
  const opening = pending && delayed;
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setDelayed(true), 350);
    return () => {
      clearTimeout(timer);
      setDelayed(false);
    };
  }, [pending]);
  const [error, setError] = useState('');
  const passkeys = useSyncExternalStore(subscribe, supportsPasskeys, () => false);

  async function run(action: Action, code = '') {
    if (busy) return;
    setBusy(action);
    setError('');
    try {
      const result = await authenticate(action, code);
      if (result.error) {
        if (result.error.status === 429)
          setError('Too many attempts. Wait a minute and try again.');
        else if (action === 'beta') setError('Sign-in failed. Check your private access code.');
        else if (action === 'passkey' || action === 'register')
          setError('Passkey verification didn’t finish. Try again or continue as a guest.');
        else setError('Couldn’t complete the request. Please try again.');
        return;
      }
      if (action === 'beta' || action === 'register' || action === 'passkey') setRefreshing(true);
      await session.refetch();
    } catch {
      setError('Couldn’t connect. Check your connection and try again.');
    } finally {
      setRefreshing(false);
      setBusy(null);
    }
  }

  return { session, busy, run, error, opening, passkeys };
}
