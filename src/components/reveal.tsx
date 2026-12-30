import { type ReactNode, useLayoutEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

// Keep the content mounted through the exit, and measure it without constraining its height.
export function Reveal({ visible, children }: { visible: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState<number | null>(visible ? null : 0);
  const [size] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(visible ? 1 : 0));
  useLayoutEffect(() => {
    if (reduced || height === null || !mounted) return;
    const config = {
      duration: visible ? 240 : 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    };
    const transition = Animated.parallel([
      Animated.timing(size, { ...config, toValue: visible ? height : 0 }),
      Animated.timing(opacity, { ...config, toValue: visible ? 1 : 0 }),
    ]);
    transition.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => transition.stop();
  }, [visible, mounted, height, opacity, size, reduced]);
  if (reduced) return visible ? children : null;
  if (visible && !mounted) setMounted(true);
  if (!visible && !mounted) return null;
  return (
    <Animated.View
      aria-hidden={!visible}
      pointerEvents={visible ? 'auto' : 'none'}
      style={{ overflow: 'hidden', height: height === null ? undefined : size, opacity }}
    >
      <View
        style={{ flexShrink: 0 }}
        onLayout={({ nativeEvent }) => {
          const next = nativeEvent.layout.height;
          if (height === null) size.setValue(next);
          setHeight(next);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
