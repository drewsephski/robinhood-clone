import { Redirect } from 'expo-router';

import AccountScreen from '@/components/account/account-screen';
import { AccountPanel } from '@/components/account/account-panel';
import { LoadingScreen } from '@/components/account/loading-screen';
import { useAccount } from '@/components/account/use-account';
import { WhatsNew } from '@/components/account/whats-new';

export default function Login() {
  const account = useAccount();
  const { session, opening, busy, run, error } = account;
  const user = session.data?.user;
  const signingIn =
    busy === 'beta' || busy === 'guest' || busy === 'passkey' || busy === 'register';

  // Better Auth can publish the user before the ongoing request finishes.
  if (opening) return <LoadingScreen />;
  if (user && !signingIn) {
    if (user.welcomeDismissed && busy !== 'dismiss') return <Redirect href="/dashboard" />;
    return <WhatsNew saving={busy === 'dismiss'} error={error} onFinish={() => run('dismiss')} />;
  }
  return (
    <AccountScreen>
      <AccountPanel account={account} />
    </AccountScreen>
  );
}
