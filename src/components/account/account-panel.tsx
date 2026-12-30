import { privateBeta } from '@/lib/beta';
import { Reveal } from '@/components/reveal';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { notice } from '@/constants/landing';
import { Slide } from '@/components/slide';
import type { Action, useAccount } from './use-account';

type Props = { account: ReturnType<typeof useAccount> };

export function AccountPanel({ account }: Props) {
  const { session, busy, run, error, passkeys } = account;
  const [code, setCode] = useState('');
  const [help, setHelp] = useState(false);
  const params = useLocalSearchParams<{ mode?: string }>();
  const [signup, setSignup] = useState(params.mode === 'signup');
  const registering = signup && passkeys;
  function button(action: Action, label: string, primary = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={!!busy || session.isPending}
        onPress={() => run(action, code)}
        style={({ pressed, hovered }) => [
          styles.button,
          primary && styles.primary,
          hovered && styles.hovered,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.buttonLabel, primary && styles.dark]}>
          {busy === action ? 'Please wait…' : label}
        </Text>
      </Pressable>
    );
  }

  if (session.error) {
    return (
      <View style={styles.stack}>
        <Text style={styles.title}>Connection lost.</Text>
        <Text style={styles.body}>
          We couldn’t check your session. Check your connection and try again.
        </Text>
        <Pressable
          accessibilityRole="button"
          style={[styles.button, styles.primary]}
          onPress={() => session.refetch()}
        >
          <Text style={[styles.buttonLabel, styles.dark]}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (privateBeta) {
    return (
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>
          Your practice portfolio
        </Text>
        <Text style={styles.body}>
          Trade with simulated funds. Enter your private beta code to open your portfolio.
        </Text>
        <TextInput
          accessibilityLabel="Private beta code"
          placeholder="Access code"
          placeholderTextColor="#acb4ba"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          value={code}
          onChangeText={setCode}
          style={styles.code}
          editable={!busy}
          returnKeyType="go"
          onSubmitEditing={() => run('beta', code)}
        />
        {button('beta', 'Open portfolio', true)}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <Text style={styles.body}>
          Independent paper trading simulator. Never enter bank or brokerage credentials.
        </Text>
      </View>
    );
  }
  return (
    <Slide fill={false} index={signup ? 1 : 0}>
      <Text accessibilityRole="header" style={styles.title}>
        {registering ? 'Get started' : 'Welcome back'}
        <Text style={styles.accent}>.</Text>
      </Text>
      <Text style={styles.subtitle}>
        {registering
          ? 'Create a passkey to save your portfolio.'
          : passkeys
            ? 'Sign in to view your portfolio or continue as a guest.'
            : 'Continue as a guest to explore the app.'}
      </Text>
      <View style={styles.stack}>
        {passkeys &&
          (registering
            ? button('register', 'Create a passkey', true)
            : button('passkey', 'Sign in with a passkey', true))}
        {passkeys && (
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.muted}>or</Text>
            <View style={styles.rule} />
          </View>
        )}
        {button('guest', 'Continue as a guest', !passkeys)}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
      </View>
      <View style={styles.links}>
        {passkeys && (
          <Pressable
            accessibilityRole="button"
            disabled={!!busy || session.isPending}
            onPress={() => setSignup(!signup)}
          >
            <Text style={styles.link}>{registering ? 'Sign in instead' : 'Create an account'}</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: help }}
          onPress={() => setHelp(!help)}
        >
          <Text style={styles.link}>{help ? 'Close help' : 'Need help?'}</Text>
        </Pressable>
      </View>
      <Reveal visible={help}>
        <Text style={styles.body}>
          {passkeys
            ? 'Use the passkey you created here. Brokerage passkeys won’t work. '
            : 'You can create a passkey on the web. '}
          Guest access needs no account. Sessions last up to 30 days.
        </Text>
      </Reveal>
      <Text style={styles.body}>{notice}</Text>
    </Slide>
  );
}

const styles = StyleSheet.create({
  title: {
    color: '#fff',
    fontSize: Platform.OS === 'web' ? 42 : 38,
    letterSpacing: -2.1,
    fontWeight: '600',
  },
  accent: { color: '#ccff00' },
  subtitle: {
    color: '#acb4ba',
    fontSize: 17,
    lineHeight: 25,
    letterSpacing: -0.25,
    marginTop: 14,
    marginBottom: 36,
  },
  code: {
    color: '#fff',
    borderColor: '#586067',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    fontSize: 18,
  },
  stack: { gap: 14 },
  button: {
    borderWidth: 1,
    borderColor: '#586067',
    borderRadius: 40,
    minHeight: 56,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  primary: { backgroundColor: '#ccff00', borderColor: '#ccff00' },
  buttonLabel: { fontWeight: '600', fontSize: 17, letterSpacing: -0.35, color: '#fff' },
  dark: { color: '#000' },
  hovered: { borderColor: '#fff' },
  pressed: { opacity: 0.72 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 5 },
  rule: { height: 1, flex: 1, backgroundColor: '#303437' },
  muted: { color: '#acb4ba', fontSize: 14 },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 24,
  },
  link: {
    fontSize: 15,
    fontWeight: '500',
    color: '#fff',
    textDecorationLine: 'underline',
    paddingVertical: 12,
  },
  body: { color: '#acb4ba', fontSize: 15, lineHeight: 23, marginTop: 14 },
  error: { color: '#ffad9e', fontSize: 15, lineHeight: 21 },
});
