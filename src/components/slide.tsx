import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

// Keep the router and its session state mounted while animating the new content.
export function Slide({
  index,
  children,
  fill = true,
}: {
  index: number;
  children: ReactNode;
  fill?: boolean;
}) {
  const previous = useRef(index);
  const [offset] = useState(() => new Animated.Value(0));
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const direction = Math.sign(index - previous.current);
    previous.current = index;
    if (!direction || reduced) {
      offset.setValue(0);
      return;
    }
    offset.setValue(direction * Math.min(120, width * 0.21));
    const slide = Animated.timing(offset, {
      toValue: 0,
      duration: 310,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    slide.start();
    return () => slide.stop();
  }, [index, offset, reduced, width]);
  return (
    <Animated.View
      style={{
        flex: fill ? 1 : undefined,
        transform: [{ translateX: offset }],
        opacity: offset.interpolate({
          inputRange: [-80, 0, 80],
          outputRange: [0.38, 1, 0.38],
          extrapolate: 'clamp',
        }),
      }}
    >
      {children}
    </Animated.View>
  );
}
