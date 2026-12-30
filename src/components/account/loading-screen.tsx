import { Image, useImage } from 'expo-image';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

const enter = FadeIn.duration(220).reduceMotion(ReduceMotion.System);

const feather = require('@/assets/images/feather.png');

export function LoadingScreen({ visible }: { visible: boolean }) {
  const reduced = useReducedMotion();
  const image = useImage(feather, { maxWidth: 588 });
  if (!visible) return null;
  return (
    <Modal visible statusBarTranslucent animationType={reduced ? 'none' : 'fade'}>
      <View
        style={styles.screen}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Opening Summit"
      >
        <Animated.View style={styles.position} entering={reduced ? undefined : enter}>
          <Image source={image ?? feather} style={styles.feather} tintColor="#ccff00" />
        </Animated.View>
      </View>
    </Modal>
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
