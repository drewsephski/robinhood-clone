import { Image } from 'expo-image';
import { type ComponentRef, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExternalLink } from '@/components/external-link';
import { description, footerLinks, navigation, notice, signup, stores } from '@/constants/landing';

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
        {Object.entries(stores).map(([label, href]) => (
          <ExternalLink key={label} href={href} style={styles.store}>
            {label} ↗
          </ExternalLink>
        ))}
      </View>
      <View style={{ width, height: width * 0.86, overflow: 'hidden' }}>
        <Image
          source={require('@/public/robinhood/banner-2.jpg')}
          style={{ height: '100%', aspectRatio: 1200 / 630, position: 'absolute', right: 0 }}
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
          <Pressable accessibilityRole="button" onPress={showApp} style={styles.outline}>
            <Text style={styles.light}>Get the app ↓</Text>
          </Pressable>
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
          <ExternalLink href={signup} style={styles.primary}>
            Get started ↗
          </ExternalLink>
        </View>
        <View style={[styles.row, { marginTop: 'auto' }]}>
          <Pressable accessibilityRole="button" onPress={showApp} hitSlop={10}>
            <Text style={styles.light}>↓ Explore the app</Text>
          </Pressable>
          <Text style={styles.small}>Investing involves risk.</Text>
        </View>
      </View>
      <Download width={width} />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
        <Wordmark />
        <View style={styles.links}>
          {Object.entries({ ...navigation, ...footerLinks }).map(([label, href]) => (
            <ExternalLink key={label} href={href} style={styles.light}>
              {label}
            </ExternalLink>
          ))}
        </View>
        <Text style={styles.small}>{notice}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => scroll.current?.scrollTo({ y: 0, animated: !reducedMotion })}
        >
          <Text style={styles.light}>Back to top ↑</Text>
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
