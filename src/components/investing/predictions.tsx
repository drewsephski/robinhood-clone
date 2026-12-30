import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Chart from 'lucide-react-native/icons/chart-no-axes-combined';
import Snow from 'lucide-react-native/icons/snowflake';
import Trophy from 'lucide-react-native/icons/trophy';
import CircleCheck from 'lucide-react-native/icons/circle-check';

import { Slide } from '@/components/slide';
import { readLocal, writeLocal } from './local-data';
import { green, line, muted, orange, s } from './ui';

const events = [
  {
    id: 'market',
    topic: 'Markets',
    question: 'Will the S&P 500 close higher on Friday?',
    yes: 61,
    icon: Chart,
    tint: '#dcf8df',
  },
  {
    id: 'snow',
    topic: 'Weather',
    question: 'Will Central Park get an inch of snow this week?',
    yes: 34,
    icon: Snow,
    tint: '#deefff',
  },
  {
    id: 'game',
    topic: 'Sports',
    question: 'Will New York score first against Boston tonight?',
    yes: 52,
    icon: Trophy,
    tint: '#fff1cc',
  },
] as const;
type Event = (typeof events)[number];
type Pick = 'Yes' | 'No';
type Picks = Partial<Record<Event['id'], Pick>>;

function loadPicks(key: string): Picks {
  try {
    const saved = JSON.parse(readLocal(key) ?? '{}');
    const picks: Picks = {};
    for (const { id } of events) {
      if (saved?.[id] === 'Yes' || saved?.[id] === 'No') picks[id] = saved[id];
    }
    return picks;
  } catch {
    return {};
  }
}

export function usePredictions(userId: string) {
  const key = 'summit.predictions.v1.' + userId;
  const [saved, setSaved] = useState(() => loadPicks(key));
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(!Object.keys(saved).length);
  const [warning, setWarning] = useState('');
  function submit() {
    if (!Object.keys(draft).length) return;
    try {
      writeLocal(key, JSON.stringify(draft));
      setWarning('');
    } catch {
      setWarning('Storage is unavailable. Your picks will only last for this session.');
    }
    setSaved(draft);
    setEditing(false);
  }
  function choose(id: Event['id'], answer: Pick) {
    const next = { ...draft };
    if (next[id] === answer) delete next[id];
    else next[id] = answer;
    setDraft(next);
  }
  return { draft, saved, editing, setEditing, warning, submit, choose };
}

export function Predictions({ state }: { state: ReturnType<typeof usePredictions> }) {
  const { draft, saved, editing, setEditing, warning, submit, choose } = state;
  const picks = editing ? draft : saved;
  const count = Object.keys(picks).length;
  const majority = events.filter(({ id, yes }) => picks[id] === (yes > 50 ? 'Yes' : 'No')).length;
  return (
    <Slide index={editing ? 0 : 1} fill={false}>
      <View style={{ gap: 8 }}>
        {!editing && <CircleCheck color={green} size={40} />}
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>
          {editing ? 'Prediction markets' : 'Predictions submitted'}
        </Text>
        <Text style={s.note}>
          {editing
            ? 'Make your picks and compare them with the crowd.'
            : 'You agreed with the majority on ' +
              majority +
              ' of ' +
              count +
              (count === 1 ? ' pick.' : ' picks.')}
        </Text>
        <Text style={styles.disclaimer}>Community picks · Practice round</Text>
        {events.map(({ id, question, topic, yes, icon: Icon, tint }) => {
          const selected = picks[id];
          if (!editing && !selected) return null;
          return (
            <View key={id} style={styles.event}>
              <View style={[s.row, { gap: 14 }]}>
                <View style={[styles.tile, { backgroundColor: tint }]}>
                  <Icon size={24} color="#141717" />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.topic}>{topic}</Text>
                  <Text style={[s.text, s.bold]}>{question}</Text>
                </View>
              </View>
              {editing ? (
                <View style={s.row}>
                  {(['Yes', 'No'] as const).map((answer) => {
                    const active = selected === answer;
                    return (
                      <Pressable
                        key={answer}
                        accessibilityRole="button"
                        accessibilityLabel={topic + ' ' + answer}
                        accessibilityState={{ selected: active }}
                        onPress={() => choose(id, answer)}
                        style={({ hovered, pressed }) => [
                          styles.choice,
                          (hovered || pressed) && s.active,
                          active && styles.chosen,
                        ]}
                      >
                        <Text
                          style={[s.bold, { color: active ? 'white' : '#141717', fontSize: 16 }]}
                        >
                          {answer}
                        </Text>
                        <Text style={{ color: active ? 'white' : muted }}>
                          {answer === 'Yes' ? yes : 100 - yes}%
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <View style={s.row}>
                    <Text style={s.bold}>Your pick · {selected}</Text>
                    <Text style={s.note}>{selected === 'Yes' ? yes : 100 - yes}% agreed</Text>
                  </View>
                  <View style={styles.bar}>
                    <View style={{ flex: yes, backgroundColor: green }} />
                    <View style={{ flex: 100 - yes, backgroundColor: orange }} />
                  </View>
                  <View style={s.row}>
                    <Text style={s.note}>Yes {yes}%</Text>
                    <Text style={s.note}>No {100 - yes}%</Text>
                  </View>
                </View>
              )}
            </View>
          );
        })}
        {!!warning && (
          <Text accessibilityRole="alert" style={s.note}>
            {warning}
          </Text>
        )}
        {editing && (
          <Text style={[s.note, { textAlign: 'center' }]}>
            {count} of {events.length} selected
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={!count}
          onPress={editing ? submit : () => setEditing(true)}
          style={({ pressed, hovered }) => [
            s.button,
            { opacity: !count ? 0.36 : pressed || hovered ? 0.83 : 1 },
          ]}
        >
          <Text style={s.buttonLabel}>{editing ? 'Submit predictions' : 'Edit predictions'}</Text>
        </Pressable>
      </View>
    </Slide>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 29, fontWeight: '600', letterSpacing: -1, color: '#090a0a' },
  disclaimer: { color: muted, fontSize: 13, marginBottom: 6 },
  topic: { color: muted, fontSize: 13, fontWeight: '500' },
  event: { gap: 16, paddingVertical: 18, borderTopWidth: 1, borderTopColor: line },
  tile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  choice: {
    ...s.row,
    flex: 1,
    borderWidth: 1,
    borderColor: line,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 30,
  },
  chosen: { backgroundColor: '#0b1510', borderColor: '#0b1510' },
  bar: { height: 6, borderRadius: 3, flexDirection: 'row', gap: 3, overflow: 'hidden' },
});
