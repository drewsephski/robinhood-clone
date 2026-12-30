import { Arrow, ArrowLink } from '@/components/arrow';
import { Link } from 'expo-router';
import { Image } from 'expo-image';
import { type ComponentRef, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { actions, description, footerLinks, navigation, notice, signup } from '@/constants/landing';

const lime = '#ccff00';

function Wordmark() {
  return (
    <Image
      accessibilityLabel="Robinhood"
      source={require('@/public/robinhood/brandmark.svg')}
      contentFit="contain"
      style={styles.logo}
    />
  );
}

function Download({ width }: { width: number }) {
  const size = Math.min(width * 0.14, 84);
  return (
    <View style={styles.download}>
      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          styles.black,
          { fontSize: size, lineHeight: size, letterSpacing: -size * 0.047 },
        ]}
      >
        Robinhood in{'\n'}your pocket.
      </Text>
      <View style={styles.stores}>
        {Object.entries(actions).map(([label, href]) => (
          <ArrowLink key={label} href={href} style={styles.store} label={label} />
        ))}
      </View>
      <View style={{ width, height: width * 0.86, overflow: 'hidden' }}>
        <Image
          source={require('@/public/robinhood/phone.svg')}
          contentFit="contain"
          contentPosition="bottom"
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}

export default function LandingPage() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const appOffset = useRef(0);
  const reducedMotion = useReducedMotion();
  const size = Math.min(width * 0.153, 96);
  const showApp = () =>
    scroll.current?.scrollTo({ y: appOffset.current, animated: !reducedMotion });

  return (
    <ScrollView ref={scroll} style={styles.page} contentInsetAdjustmentBehavior="never">
      <View
        onLayout={({ nativeEvent }) => {
          appOffset.current = nativeEvent.layout.height;
        }}
        style={[
          styles.hero,
          {
            minHeight: Math.max(height, width * 1.61, 660),
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 20,
          },
        ]}
      >
        <Image
          source={require('@/public/robinhood/summit-portrait.jpg')}
          contentFit="cover"
          contentPosition={{ left: '68%', top: '100%' }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.row}>
          <Wordmark />
          <Link href="/login" style={[styles.light, styles.outline]}>
            Sign in
          </Link>
        </View>
        <View style={[styles.intro, { marginTop: height * 0.065 }]}>
          <Text
            accessibilityRole="header"
            style={[
              styles.title,
              { fontSize: size, lineHeight: size, letterSpacing: -size * 0.047 },
            ]}
          >
            Investing for{'\n'}everyone<Text style={{ color: lime }}>.</Text>
          </Text>
          <Text style={styles.description}>{description}</Text>
          <ArrowLink href={signup} label="Get started" style={styles.primary} />
        </View>
        <View style={[styles.row, { marginTop: 'auto' }]}>
          <Pressable accessibilityRole="button" onPress={showApp} hitSlop={10}>
            {({ pressed }) => (
              <View style={styles.row}>
                <Arrow direction="down" pressed={pressed} color="white" />
                <Text style={styles.light}>Explore the app</Text>
              </View>
            )}
          </Pressable>
          <Text style={styles.small}>Investing involves risk.</Text>
        </View>
      </View>
      <Download width={width} />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
        <Wordmark />
        <View style={styles.links}>
          {Object.entries({ ...navigation, ...footerLinks }).map(([label, href]) => (
            <Link key={label} href={href} style={styles.light}>
              {label}
            </Link>
          ))}
        </View>
        <Text style={styles.small}>{notice}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => scroll.current?.scrollTo({ y: 0, animated: !reducedMotion })}
        >
          {({ pressed }) => (
            <View style={[styles.row, { alignSelf: 'flex-start' }]}>
              <Text style={styles.light}>Back to top</Text>
              <Arrow direction="up" color="white" pressed={pressed} />
            </View>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#000' },
  hero: { paddingHorizontal: '5.75%', backgroundColor: '#041524' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  logo: { width: 138, height: 28 },
  light: { color: '#fff', fontWeight: '500' },
  small: { color: '#ddd', fontSize: 12 },
  outline: {
    borderRadius: 32,
    borderColor: '#fff',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  intro: { alignItems: 'flex-start', gap: 20, paddingBottom: 42 },
  title: { color: '#fff', fontWeight: '600' },
  description: { color: '#fff', maxWidth: 285, fontSize: 20, lineHeight: 26, letterSpacing: -0.5 },
  primary: {
    color: '#000',
    backgroundColor: lime,
    fontSize: 19,
    fontWeight: '600',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 36,
    overflow: 'hidden',
  },
  download: { alignItems: 'center', backgroundColor: lime, paddingTop: 54, gap: 28 },
  black: { textAlign: 'center', color: '#000' },
  stores: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  store: {
    backgroundColor: '#000',
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 32,
    overflow: 'hidden',
  },
  footer: { padding: 24, gap: 24 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
});
