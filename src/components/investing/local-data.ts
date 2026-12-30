import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export function readLocal(key: string) {
  return Platform.OS === 'web' ? localStorage.getItem(key) : SecureStore.getItem(key);
}

export function writeLocal(key: string, value: string) {
  if (Platform.OS === 'web') localStorage.setItem(key, value);
  else SecureStore.setItem(key, value);
}
