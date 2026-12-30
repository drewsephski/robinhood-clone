import { useEffect } from 'react';
import { Link, type Href } from 'expo-router';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import ArrowUp from 'lucide-react-native/icons/arrow-up';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import {
  Platform,
  Pressable,
  StyleSheet,
  type StyleProp,
  Text,
  type TextStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

// Directional pullbacks adapted from https://lucide-animated.com for Expo and web.
const icons = {
  out: ArrowUpRight,
  down: ArrowDown,
  up: ArrowUp,
  left: ArrowLeft,
  right: ArrowRight,
  expand: ChevronDown,
  collapse: ChevronUp,
  next: ChevronRight,
  previous: ChevronLeft,
};
type Props = { direction?: keyof typeof icons; size?: number; color?: string; pressed?: boolean };

export function Arrow({ direction = 'out', size, color, pressed }: Props) {
  const Icon = icons[direction];
  if (Platform.OS === 'web')
    return (
      <span aria-hidden="true" className={'motion-arrow ' + direction} style={{ fontSize: size }}>
        <Icon size="1em" color={color ?? 'currentColor'} strokeWidth={2.35} />
      </span>
    );
  return <NativeArrow direction={direction} size={size} color={color} pressed={pressed} />;
}

const motion = {
  out: [-4, 4, 0.85, 0.85],
  down: [0, -3, 1, 0.82],
  up: [0, 3, 1, 0.82],
  left: [3, 0, 0.82, 1],
  right: [-3, 0, 0.82, 1],
  expand: [0, 3, 1, 1],
  collapse: [0, -3, 1, 1],
  next: [3, 0, 1, 1],
  previous: [-3, 0, 1, 1],
};

function NativeArrow({ direction = 'out', size = 20, color = 'black', pressed }: Props) {
  const Icon = icons[direction];
  const reduce = useReducedMotion();
  const progress = useSharedValue(0);
  const [x, y, sx, sy] = motion[direction];
  useEffect(() => {
    if (pressed && !reduce) {
      progress.set(
        withSequence(withTiming(1, { duration: 200 }), withTiming(0, { duration: 280 })),
      );
    }
  }, [pressed, progress, reduce]);
  const style = useAnimatedStyle(() => {
    const t = progress.get();
    return {
      transform: [
        { translateX: x * t },
        { translateY: y * t },
        { scaleX: 1 + (sx - 1) * t },
        { scaleY: 1 + (sy - 1) * t },
      ],
    };
  });
  return (
    <Animated.View style={style}>
      <Icon color={color} size={size} strokeWidth={2.35} />
    </Animated.View>
  );
}

export function ArrowLink({
  label,
  href,
  style,
  back = false,
  replace = false,
}: {
  label: string;
  href: Href;
  style: StyleProp<TextStyle>;
  back?: boolean;
  replace?: boolean;
}) {
  const flat = StyleSheet.flatten(style) ?? {};
  if (Platform.OS === 'web') {
    return (
      <Link
        href={href}
        replace={replace}
        style={{ ...flat, display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        {back && <Arrow direction="left" />}
        {label}
        {!back && <Arrow direction="right" />}
      </Link>
    );
  }
  const { color, fontWeight, fontSize, ...container } = flat;
  const ink = String(color ?? 'black');
  return (
    <Link asChild href={href} replace={replace}>
      <Pressable
        style={{ ...container, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        accessibilityRole="link"
      >
        {({ pressed }) => (
          <>
            {back && <Arrow direction="left" color="white" pressed={pressed} />}
            <Text style={{ color, fontWeight, fontSize }}>{label}</Text>
            {!back && <Arrow direction="right" pressed={pressed} color={ink} />}
          </>
        )}
      </Pressable>
    </Link>
  );
}
