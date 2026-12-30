import { useState } from 'react';

import AccountScreen from '@/components/account/account-screen';
import { AccountPanel } from '@/components/account/account-panel';
import { LoadingScreen } from '@/components/account/loading-screen';
import { useAccount } from '@/components/account/use-account';
import { WhatsNew } from '@/components/account/whats-new';

export default function Login() {
  const account = useAccount();
  const { session, opening, busy, run, error } = account;
  const user = session.data?.user;
  const [preview, setPreview] = useState(false);

  return (
    <>
      <LoadingScreen visible={opening} />
      {user && (preview || !user.welcomeDismissed) ? (
        <WhatsNew
          saving={busy === 'dismiss'}
          error={error}
          onFinish={() => (preview ? setPreview(false) : run('dismiss'))}
        />
      ) : (
        <AccountScreen>
          <AccountPanel account={account} onPreview={() => setPreview(true)} />
        </AccountScreen>
      )}
    </>
  );
}
