import { Link } from 'expo-router';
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
        <Link href="/" style={[styles.back, { top: insets.top + 16 }]}>
          ← Back
        </Link>
      </View>
      <View style={styles.body}>
        <Text style={styles.brand}>Summit</Text>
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
  brand: { color: '#ccff00', fontWeight: '600', fontSize: 22, letterSpacing: -1, marginBottom: 28 },
});
