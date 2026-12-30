import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Action, useAccount } from './use-account';

type Props = { account: ReturnType<typeof useAccount>; onPreview: () => void };

export function AccountPanel({ account, onPreview }: Props) {
  const { session, busy, run, error, passkeys } = account;
  const [help, setHelp] = useState(false);
  const params = useLocalSearchParams<{ mode?: string }>();
  const [signup, setSignup] = useState(params.mode === 'signup');
  const user = session.data?.user;
  const registering = signup && passkeys;
  function button(action: Action, label: string, primary = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={!!busy || session.isPending}
        onPress={() => run(action)}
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

  if (session.error && !user) {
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

  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>
        {user
          ? user.isAnonymous
            ? 'Guest session'
            : 'You’re signed in'
          : registering
            ? 'Join Summit'
            : 'Welcome back'}
        <Text style={styles.accent}>.</Text>
      </Text>
      <Text style={styles.subtitle}>
        {user
          ? user.isAnonymous
            ? 'You’re exploring Summit as a guest. This session is temporary.'
            : `Signed in to Summit as ${user.name}.`
          : registering
            ? 'Create a passkey for this independent demo. Your Robinhood account stays separate.'
            : 'Sign in to Summit, an independent demo. Your Robinhood account stays separate.'}
      </Text>
      <View style={styles.stack}>
        {user ? (
          <>
            <Pressable
              accessibilityRole="button"
              style={[styles.button, styles.primary]}
              onPress={onPreview}
              disabled={!!busy}
            >
              <Text style={[styles.buttonLabel, styles.dark]}>What’s new</Text>
            </Pressable>
            {button('logout', 'Sign out')}
          </>
        ) : (
          <>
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
          </>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
      </View>
      {!user && (
        <View style={styles.links}>
          {passkeys && (
            <Pressable
              accessibilityRole="button"
              disabled={!!busy || session.isPending}
              onPress={() => setSignup(!signup)}
            >
              <Text style={styles.link}>
                {registering ? 'Sign in instead' : 'Create an account'}
              </Text>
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
      )}
      {!user && help && (
        <Text style={styles.body}>
          {passkeys
            ? 'Choose Create a passkey during signup to save a Summit passkey on this device. To sign in again, use the same passkey. '
            : 'You can create a Summit passkey on the secure web version. '}
          Guest access needs no account. Sessions last up to 30 days. Summit cannot access brokerage
          accounts.
        </Text>
      )}
    </View>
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
