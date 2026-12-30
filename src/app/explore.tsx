import { ArrowLink } from '@/components/arrow';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { notice } from '@/constants/landing';

const topics = {
  investing: {
    title: 'Investing',
    copy: 'Track your portfolio, compare stocks and ETFs, and build a watchlist for paper trading.',
  },
  learn: {
    title: 'Learn',
    copy: 'APY stands for annual percentage yield. It describes how much interest cash could earn in a year with compounding. A match works differently. It adds a percentage of an eligible contribution to a retirement account.',
  },
  support: {
    title: 'Sign-in help',
    copy: 'Choose Open app and continue as a guest to look around. On a supported browser, choose Create an account to save a paper trading passkey. Sign in again using the same passkey. You can sign out on the account screen.',
  },
  disclosures: {
    title: 'Disclosures',
    copy: 'Paper trading uses simulated prices, balances and rewards. No brokerage orders, transfers or subscriptions are available.',
  },
  privacy: {
    title: 'Privacy',
    copy: 'Your watchlist and predictions stay on this device. The app stores your account, session, welcome preference and the public key for any passkey you create. Signing out ends your session.',
  },
};

export default function Explore() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const page =
    topic && Object.hasOwn(topics, topic) ? topics[topic as keyof typeof topics] : topics.learn;
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + 20,
        paddingBottom: insets.bottom + 28,
      }}
    >
      <View style={styles.column}>
        <ArrowLink href="/" back replace label="Home" style={styles.back} />
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {page.title}
            <Text style={styles.lime}>.</Text>
          </Text>
          <Text style={styles.copy}>{page.copy}</Text>
          <ArrowLink href="/login" label="Open app" style={styles.button} />
        </View>
        <Text style={styles.notice}>{notice}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#041524' },
  column: { flexGrow: 1, maxWidth: 690, width: '100%', alignSelf: 'center', paddingHorizontal: 24 },
  content: { marginVertical: 'auto', paddingVertical: 56, alignItems: 'flex-start', gap: 26 },
  title: { color: 'white', fontWeight: '600', fontSize: 44, letterSpacing: -2 },
  lime: { color: '#ccff00' },
  copy: { color: '#e4ecee', fontSize: 19, lineHeight: 30 },
  back: { color: 'white', fontSize: 17, paddingVertical: 12, alignSelf: 'flex-start' },
  notice: { color: '#acb4ba', fontSize: 14 },
  button: {
    backgroundColor: '#ccff00',
    color: 'black',
    borderRadius: 32,
    overflow: 'hidden',
    paddingVertical: 15,
    paddingHorizontal: 24,
    fontWeight: '600',
    fontSize: 18,
  },
});
