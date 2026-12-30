import { privateBeta } from '@/lib/beta';
import { Reveal } from '@/components/reveal';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function Benefit({ title, copy }: { title: string; copy: string }) {
  return (
    <View style={styles.benefit}>
      <Image source={require('@/assets/images/sparkle.svg')} style={styles.star} />
      <View style={styles.description}>
        <Text style={[styles.body, styles.bold]}>{title}</Text>
        <Text style={styles.body}>{copy}</Text>
      </View>
    </View>
  );
}

function Details({ label, children }: { label: string; children: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
      >
        <Text style={[styles.fine, styles.link]}>{label}</Text>
      </Pressable>
      <Reveal visible={expanded}>
        <Text style={styles.fine}>{children}</Text>
      </Reveal>
    </View>
  );
}

type Props = { onFinish: () => void; saving: boolean; error: string };

export function WhatsNew({ onFinish, saving, error }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 900;
  const compact = !wide && height < 750;
  const handHeight = wide
    ? Math.min(320, height * 0.38)
    : compact
      ? 110
      : Math.min(190, height * 0.19);
  const spacing = compact ? 20 : 34;
  return (
    <Animated.View
      style={styles.screen}
      entering={FadeInDown.duration(260).reduceMotion(ReduceMotion.System)}
    >
      <StatusBar style="light" />
      <ScrollView
        nativeID="welcome"
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          disabled={saving}
          onPress={onFinish}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <View style={styles.slash} />
          <View style={[styles.slash, styles.reverse]} />
        </Pressable>
        <View style={[styles.content, { gap: spacing }, wide && styles.wide]}>
          <View style={[styles.hero, wide && styles.column, { gap: spacing }]}>
            <Image
              source={require('@/assets/images/welcome-hand.svg')}
              contentFit="contain"
              style={{ height: handHeight, width: handHeight * 0.625 }}
            />
            <Text
              accessibilityRole="header"
              style={[styles.title, { fontSize: wide ? 43 : Math.min(36, width * 0.081) }]}
            >
              {privateBeta ? 'Practice trading' : 'Check out what’s new'}
            </Text>
          </View>
          <View style={[styles.offers, { gap: spacing }, wide && styles.column]}>
            {privateBeta ? (
              <View style={styles.benefits}>
                <Benefit
                  title="Simulated balances"
                  copy="Practice buying and selling without moving real money."
                />
                <Benefit
                  title="Orders keep working"
                  copy="Leave a limit order open and check Activity later to see its fills."
                />
                <Benefit
                  title="Your account stays with you"
                  copy="Keep your beta code to reopen the same portfolio after signing out."
                />
              </View>
            ) : (
              <>
                <View style={styles.benefits}>
                  <Benefit
                    title="4.25% APY with Robinhood Gold"
                    copy="Get a boosted rate on your uninvested cash for 60 days, then earn 3.75%."
                  />
                  <Benefit
                    title="Get a 3% boost on retirement*"
                    copy="Earn extra on annual IRA contributions."
                  />
                </View>
                <View style={styles.terms}>
                  <View>
                    <Text style={styles.fine}>
                      Gold pricing in this example is $5/mo. The boosted rate excludes IRAs and may
                      change.
                    </Text>
                    <Details label="Terms apply">
                      The 4.25% APY covers 60 days, which may be nonconsecutive. Continuing won’t
                      start a subscription or charge you.
                    </Details>
                  </View>
                  <View>
                    <Text style={styles.fine}>
                      *The 3% match requires Gold for one year from the first match and a Robinhood
                      IRA for five years.
                    </Text>
                    <Details label="IRA match limitations">
                      Only eligible annual IRA contributions count toward the match in this example.
                    </Details>
                  </View>
                </View>
              </>
            )}
            <View>
              {!!error && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={onFinish}
                style={({ pressed }) => [styles.continue, pressed && styles.pressed]}
              >
                <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Continue'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#004b2d',
    backgroundImage: 'linear-gradient(180deg, #005e36, #003f25)',
  },
  scroll: { flexGrow: 1, paddingHorizontal: 16 },
  close: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#b2d9ca',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#00351f',
  },
  slash: {
    backgroundColor: '#001811',
    width: 21,
    height: 2.5,
    position: 'absolute',
    transform: [{ rotate: '45deg' }],
  },
  reverse: { transform: [{ rotate: '-45deg' }] },
  content: {
    width: '100%',
    maxWidth: 500,
    paddingHorizontal: 8,
    flexGrow: 1,
    alignSelf: 'center',
    paddingTop: 18,
    justifyContent: 'space-evenly',
  },
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 1100,
    paddingHorizontal: 32,
    paddingTop: 0,
    paddingBottom: 40,
  },
  column: { flex: 1, maxWidth: 470 },
  hero: { alignItems: 'center' },
  title: { color: 'white', fontWeight: '500', textAlign: 'center', letterSpacing: -0.9 },
  offers: { justifyContent: 'space-evenly' },
  benefits: { gap: 20 },
  benefit: { flexDirection: 'row', gap: 18 },
  star: { width: 20, height: 20, marginTop: 9 },
  description: { flex: 1, gap: 2 },
  body: { fontSize: 16, lineHeight: 23, color: 'white', letterSpacing: -0.25 },
  bold: { fontWeight: '700' },
  terms: { gap: 16 },
  fine: { fontSize: 13.5, lineHeight: 20, color: '#bbd3c9' },
  link: { fontWeight: '700', textDecorationLine: 'underline', alignSelf: 'flex-start' },
  continue: {
    backgroundColor: 'white',
    minHeight: 48,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  pressed: { opacity: 0.78 },
  buttonText: { color: '#002b1b', fontSize: 16, fontWeight: '700' },
  error: { color: '#fff', marginBottom: 14 },
});
