import { privateBeta } from '@/lib/beta';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

const enter = FadeIn.duration(220).reduceMotion(ReduceMotion.System);

const feather = privateBeta
  ? require('@/assets/images/summit-mark.png')
  : require('@/assets/images/feather.png');

export function LoadingScreen() {
  const reduced = useReducedMotion();
  return (
    <View
      style={styles.screen}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={privateBeta ? 'Opening Summit Paper' : 'Opening Robinhood'}
    >
      <Animated.View style={styles.position} entering={reduced ? undefined : enter}>
        <Image source={feather} style={styles.feather} tintColor="#ccff00" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
  },
  position: {
    height: '68%',
    justifyContent: 'center',
  },
  feather: { width: 196, height: 196 },
});
