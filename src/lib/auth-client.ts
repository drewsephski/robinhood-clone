import { expoClient } from '@better-auth/expo/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { anonymousClient, inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { auth } from '@/server/auth';

const host = Constants.expoConfig?.hostUri;
export const apiOrigin =
  Platform.OS === 'web'
    ? ''
    : (process.env.EXPO_PUBLIC_AUTH_URL ?? (__DEV__ && host ? `http://${host}` : ''));

export const authClient = createAuthClient({
  baseURL: apiOrigin || undefined,
  plugins: [
    anonymousClient(),
    inferAdditionalFields<typeof auth>(),
    passkeyClient(),
    expoClient({
      scheme: 'summit-preview',
      storage: SecureStore,
      storagePrefix: 'summit',
      disableCache: true,
    }),
  ],
});
