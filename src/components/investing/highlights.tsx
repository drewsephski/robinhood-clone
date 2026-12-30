import { Reveal } from '@/components/reveal';
import { Slide } from '@/components/slide';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Arrow } from '@/components/arrow';
import { Icon, line, s, Sheet } from './ui';

const cards = [
  {
    title: 'The Gold Card',
    copy: 'Earn 3% cash back across the board. No cap on earnings.',
    action: 'See benefits',
    detail: 'At 3% cash back, a $100 purchase earns $3 in rewards.',
  },
  {
    title: 'Upcoming market closure',
    copy: 'Stocks and options will be closed on January 1 in this sample calendar.',
    action: 'View schedule',
    detail:
      'The market reopens January 4 at 9:30 AM ET. You can still explore historical prices and edit your watchlist.',
  },
  {
    title: 'Crypto tax lots',
    copy: 'Take a closer look at the purchases behind a crypto position.',
    action: 'See example',
    detail:
      'Two purchases of 0.1 BTC, one at $8,000 and one at $9,000, make up a single 0.2 BTC holding with two lots.',
  },
];

export function Highlights() {
  const [index, setIndex] = useState(0);
  const [detail, setDetail] = useState(false);
  const start = useRef({ x: 0, y: 0 });
  const [hidden, setHidden] = useState(false);

  const card = cards[index];
  const gold = index === 0;
  const ink = gold ? '#fff3cc' : '#141616';
  function step(delta: number) {
    setIndex((i) => (i + cards.length + delta) % cards.length);
  }
  return (
    <Reveal visible={!hidden}>
      <Slide fill={false} index={index}>
        <View
          style={[styles.card, gold && styles.gold]}
          onTouchStart={({ nativeEvent }) => {
            start.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
          }}
          onTouchEnd={({ nativeEvent }) => {
            const dx = nativeEvent.pageX - start.current.x;
            const dy = nativeEvent.pageY - start.current.y;
            if (Math.abs(dx) > Math.max(55, Math.abs(dy))) step(dx < 0 ? 1 : -1);
          }}
        >
          {gold && (
            <View style={styles.art}>
              <View style={styles.metal}>
                <Image
                  source={require('@/assets/images/feather.png')}
                  tintColor="#6e4a1c"
                  style={{ width: 50, height: 50 }}
                />
                <View style={styles.chip} />
              </View>
            </View>
          )}
          <View style={styles.main}>
            <View style={s.row}>
              <Text
                style={[s.bold, { color: gold ? '#ffdd85' : '#535e65', fontSize: 15, flex: 1 }]}
              >
                {gold ? '★  ' : ''}
                {card.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss updates"
                onPress={() => setHidden(true)}
                hitSlop={10}
              >
                <Icon name="close" color={ink} size={18} />
              </Pressable>
            </View>
            <Text style={[s.text, { color: ink }]}>{card.copy}</Text>
            <View style={[s.row, { marginTop: 'auto' }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetail(true)}
                hitSlop={6}
                style={{ flexShrink: 1 }}
              >
                <Text style={[s.bold, { color: ink, textDecorationLine: 'underline' }]}>
                  {card.action}
                </Text>
              </Pressable>
              <View style={s.row}>
                <Pressable
                  onPress={() => step(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Previous update"
                  hitSlop={6}
                >
                  {({ pressed }) => (
                    <Arrow direction="previous" size={18} color={ink} pressed={pressed} />
                  )}
                </Pressable>
                <Text style={{ color: ink, fontSize: 13 }}>
                  {index + 1}/{cards.length}
                </Text>
                <Pressable
                  onPress={() => step(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Next update"
                  hitSlop={6}
                >
                  {({ pressed }) => (
                    <Arrow direction="next" size={18} color={ink} pressed={pressed} />
                  )}
                </Pressable>
              </View>
            </View>
          </View>
          {detail && (
            <Sheet title={card.title} close={() => setDetail(false)}>
              <Text style={s.text}>{card.detail}</Text>
            </Sheet>
          )}
        </View>
      </Slide>
    </Reveal>
  );
}
const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: line,
    minHeight: 166,
    overflow: 'hidden',
    padding: 12,
  },
  gold: {
    backgroundColor: '#1b170d',
    borderColor: '#292315',
    backgroundImage: 'linear-gradient(120deg,#2a2211,#16130c)',
  },
  main: { flex: 1, paddingVertical: 5, gap: 12 },
  art: {
    width: '25%',
    backgroundColor: '#0c0a06',
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: 'radial-gradient(ellipse at 50% 85%,#725229,#0d0c07 68%)',
  },
  metal: {
    width: 155,
    height: 101,
    borderRadius: 8,
    backgroundColor: '#c69d52',
    backgroundImage: 'linear-gradient(130deg,#906022,#ffdf83,#ae7c35,#dcb35b)',
    borderWidth: 1,
    borderColor: '#ffedbf',
    transform: [{ rotate: '-11deg' }],
    alignItems: 'flex-end',
    right: 22,
    boxShadow: '0 8px 14px #0009',
  },
  chip: {
    width: 20,
    height: 15,
    borderRadius: 4,
    borderColor: '#9c7539',
    backgroundColor: '#ead699',
    borderWidth: 1,
    marginRight: 64,
  },
});
