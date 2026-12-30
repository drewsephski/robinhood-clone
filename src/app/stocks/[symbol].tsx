import { Redirect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { useAccount } from '@/components/account/use-account';
import { assets } from '@/components/investing/market';
import { StockScreen } from '@/components/investing/stock-screen';

export default function StockRoute() {
  const { symbol, account } = useLocalSearchParams<{ symbol: string; account?: string }>();
  const { session } = useAccount();
  const user = session.data?.user;
  if (session.isPending) return <View style={{ flex: 1, backgroundColor: '#fff' }} />;
  if (!user?.welcomeDismissed) return <Redirect href="/login" />;
  const asset = assets.find((item) => item.ticker === symbol);
  if (!asset) return <Redirect href="/dashboard" />;
  const portfolio = asset.crypto ? 'Crypto' : account === 'Roth IRA' ? 'Roth IRA' : 'Investing';
  return (
    <>
      <StatusBar style="dark" />
      <StockScreen
        key={[user.id, portfolio, symbol].join(':')}
        userId={user.id}
        asset={asset}
        account={portfolio}
      />
    </>
  );
}
