import { privateBeta } from '@/lib/beta';
import { ArrowLink } from '@/components/arrow';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ReactNode } from 'react';

export default function AccountScreen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 32 }}
    >
      <View style={styles.art}>
        <Image
          source={require('@/public/robinhood/summit.jpg')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
        {!privateBeta && (
          <ArrowLink href="/" back label="Back" style={[styles.back, { top: insets.top + 16 }]} />
        )}
      </View>
      <View style={styles.body}>
        {privateBeta ? (
          <Text style={styles.name}>Summit Paper</Text>
        ) : (
          <Image
            source={require('@/public/robinhood/brandmark.svg')}
            accessibilityLabel="Robinhood"
            contentFit="contain"
            style={styles.brand}
          />
        )}
        {children}
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  screen: { backgroundColor: '#000' },
  art: { width: '100%', aspectRatio: 1.72, backgroundColor: '#041524' },
  back: { position: 'absolute', left: 24, color: '#fff', fontSize: 16, paddingVertical: 8 },
  body: { padding: 24, maxWidth: 540, width: '100%', alignSelf: 'center' },
  name: { color: '#ccff00', fontSize: 20, fontWeight: '700', marginBottom: 24 },
  brand: { width: 152, height: 30, marginBottom: 28 },
});
