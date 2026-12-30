import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { useAccount } from '@/components/account/use-account';
import { Dashboard } from '@/components/investing/dashboard';

export default function DashboardRoute() {
  const { session, run, busy, error } = useAccount();
  const user = session.data?.user;
  if (session.isPending) return <View style={{ flex: 1, backgroundColor: '#fff' }} />;
  if (!user?.welcomeDismissed) return <Redirect href="/login" />;
  return (
    <>
      <StatusBar style="dark" />
      <Dashboard
        key={user.id}
        user={user}
        signOut={() => run('logout')}
        signingOut={busy === 'logout'}
        error={error}
      />
    </>
  );
}
