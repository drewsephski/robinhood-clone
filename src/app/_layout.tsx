import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

SplashScreen.setOptions({ fade: true, duration: 250 });

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Slot />
    </>
  );
}
