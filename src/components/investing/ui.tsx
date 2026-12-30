import { Arrow } from '@/components/arrow';
import { type ReactNode, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

export const green = '#00c800',
  orange = '#ff5000',
  muted = '#657078',
  line = '#e3e8ec';
const paths = {
  Investing: 'M3 14 9 8l4 4 8-8v4l-8 8-4-4-6 6zm0 7v-1l6-6 4 4 8-8v11z',
  Crypto:
    'M9 1h2v2h2V1h2v2.5A9 9 0 0 1 21 10h-3a6.2 6.2 0 1 0 0 4h3a9 9 0 0 1-6 6.5V23h-2v-2h-2v2H9v-2.5a9 9 0 0 1 0-17z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Search:
    'M10 2a8 8 0 1 0 4.4 14.7l5.8 5.8 2.3-2.3-5.8-5.8A8 8 0 0 0 10 2m0 3a5 5 0 1 1 0 10 5 5 0 1 1 0-10',
  Lists: 'M4 2h16v21l-8-5-8 5zM7 5v12.6l5-3 5 3V5Z',
  Account: 'M12 1a5 5 0 1 0 0 10 5 5 0 1 0 0-10M2 23a10 10 0 0 1 20 0Z',
  menu: 'M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z',

  close:
    'M4 5.5 5.5 4l6.5 6.5L18.5 4 20 5.5 13.5 12l6.5 6.5-1.5 1.5-6.5-6.5L5.5 20 4 18.5l6.5-6.5Z',
  plus: 'M11 3h2v8h8v2h-8v8h-2v-8H3v-2h8z',
  settings:
    'M2 5h5V3h3v6H7V7H2zm10 0h10v2H12zM2 11h12v-2h3v6h-3v-2H2zm17 0h3v2h-3zM2 17h6v-2h3v6H8v-2H2zm11 0h9v2h-9z',
};
export function Icon({
  name,
  size = 22,
  color = '#050606',
}: {
  name: keyof typeof paths;
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path fillRule="evenodd" fill={color} d={paths[name]} />
    </Svg>
  );
}

export function Sheet({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode | ((dismiss: (after: () => void) => void) => ReactNode);
  close: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    const enter = Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? 0 : 285,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    enter.start();
    return () => enter.stop();
  }, [progress, reduced]);

  function dismiss(after: () => void) {
    if (reduced) return after();
    Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) after();
    });
  }
  const requestClose = () => dismiss(close);
  return (
    <Modal transparent animationType="none" onRequestClose={requestClose}>
      <Animated.View style={[s.backdrop, { opacity: progress }]}>
        <Pressable
          accessibilityLabel="Dismiss panel"
          style={StyleSheet.absoluteFill}
          onPress={requestClose}
        />
        <Animated.View
          style={[
            s.sheet,
            {
              paddingBottom: Math.max(insets.bottom, 24),
              transform: [
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [96, 0] }) },
              ],
            },
          ]}
        >
          <View style={s.row}>
            <Text accessibilityRole="header" style={[s.heading, { flex: 1 }]}>
              {title}
            </Text>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              onPress={requestClose}
              style={s.round}
            >
              <Icon name="close" size={19} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ gap: 14 }}
          >
            {typeof children === 'function' ? children(dismiss) : children}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
export function Row({
  label,
  value,
  action,
}: {
  label: string;
  value?: string;
  action?: () => void;
}) {
  const content = (pressed = false) => (
    <>
      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
      {value && <Text style={s.text}>{value}</Text>}
      {action && <Arrow pressed={pressed} direction="next" size={17} color={muted} />}
    </>
  );
  return action ? (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({ pressed, hovered }) => [s.item, (pressed || hovered) && s.active]}
    >
      {({ pressed }) => content(pressed)}
    </Pressable>
  ) : (
    <View style={s.item}>{content()}</View>
  );
}

export const s = StyleSheet.create({
  badge: {
    borderRadius: 30,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: '#ffda81',
    backgroundImage: 'linear-gradient(110deg,#ffc65c,#ffe7ac)',
  },
  tag: { fontSize: 12, color: '#211802', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: line,
  },
  heading: { fontSize: 24, fontWeight: '600', letterSpacing: -0.8, color: '#070808' },
  text: { fontSize: 16, color: '#090a0a', lineHeight: 22 },
  bold: { fontWeight: '600' },
  note: { fontSize: 14, lineHeight: 21, color: muted },
  round: {
    width: 42,
    height: 42,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: line,
    backgroundColor: '#fff',
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#00100c55',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: 'white',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    gap: 20,
    width: '100%',
    maxWidth: 570,
    maxHeight: '90%',
    padding: 24,
    boxShadow: '0 -8px 35px #0000000a',
  },
  active: { backgroundColor: '#f4f6f7' },
  button: { backgroundColor: '#101212', padding: 15, borderRadius: 34, alignItems: 'center' },
  buttonLabel: { color: 'white', fontSize: 16, fontWeight: '600' },
});
