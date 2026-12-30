import { Redirect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { lazy, Suspense } from 'react';
import { LoadingScreen } from '@/components/account/loading-screen';

import { useAccount } from '@/components/account/use-account';
import { assets } from '@/components/investing/market';

const StockScreen = lazy(async () => ({
  default: (await import('@/components/investing/stock-screen')).StockScreen,
}));

export default function StockRoute() {
  const { symbol, account } = useLocalSearchParams<{ symbol: string; account?: string }>();
  const { session } = useAccount();
  const user = session.data?.user;
  if (session.isPending) return <LoadingScreen />;
  if (!user?.welcomeDismissed) return <Redirect href="/login" />;
  const asset = assets.find((item) => item.ticker === symbol);
  if (!asset) return <Redirect href="/dashboard" />;
  const portfolio = asset.crypto ? 'Crypto' : account === 'Roth IRA' ? 'Roth IRA' : 'Investing';
  return (
    <Suspense fallback={<LoadingScreen />}>
      <StatusBar style="dark" />
      <StockScreen
        key={[user.id, portfolio, symbol].join(':')}
        userId={user.id}
        asset={asset}
        account={portfolio}
      />
    </Suspense>
  );
}
