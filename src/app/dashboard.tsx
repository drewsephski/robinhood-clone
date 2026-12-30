import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { lazy, Suspense } from 'react';
import { LoadingScreen } from '@/components/account/loading-screen';

import { useAccount } from '@/components/account/use-account';

const Dashboard = lazy(async () => ({
  default: (await import('@/components/investing/dashboard')).Dashboard,
}));

export default function DashboardRoute() {
  const { session, run, busy, error } = useAccount();
  const user = session.data?.user;
  if (session.isPending) return <LoadingScreen />;
  if (!user?.welcomeDismissed) return <Redirect href="/login" />;
  return (
    <Suspense fallback={<LoadingScreen />}>
      <StatusBar style="dark" />
      <Dashboard
        key={user.id}
        user={user}
        signOut={() => run('logout')}
        signingOut={busy === 'logout'}
        error={error}
      />
    </Suspense>
  );
}
