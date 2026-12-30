import { useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { authClient } from '@/lib/auth-client';

export type Action = 'passkey' | 'register' | 'guest' | 'dismiss' | 'logout';

function authenticate(action: Action) {
  switch (action) {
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
  const reducedMotion = useReducedMotion();
  const [busy, setBusy] = useState<Action | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const passkeys = useSyncExternalStore(subscribe, supportsPasskeys, () => false);

  async function run(action: Action) {
    if (busy) return;
    setBusy(action);
    setError('');
    try {
      const result = await authenticate(action);
      if (result.error) {
        if (result.error.status === 429)
          setError('Too many attempts. Wait a minute and try again.');
        else if (action === 'passkey' || action === 'register')
          setError('Passkey verification didn’t finish. Try again or continue as a guest.');
        else setError('Couldn’t complete the request. Please try again.');
        return;
      }
      if (action === 'logout' || action === 'dismiss') {
        await session.refetch();
        return;
      }
      setOpening(true);
      // Keep a fast local response from flashing a single frame of the transition.
      await Promise.all([
        session.refetch(),
        new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : 800)),
      ]);
    } catch {
      setError('Summit couldn’t connect. Check your connection and try again.');
    } finally {
      setOpening(false);
      setBusy(null);
    }
  }

  return { session, busy, run, error, opening, passkeys };
}
