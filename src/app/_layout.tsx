import '@/scrollbars.css';
import { Slide } from '@/components/slide';
import { isRunningInExpoGo } from 'expo';
import { Slot, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

if (!isRunningInExpoGo()) SplashScreen.setOptions({ fade: true, duration: 250 });

export default function RootLayout() {
  const path = usePathname();
  const page = path.startsWith('/stocks/')
    ? 4
    : ['/', '/explore', '/login', '/dashboard'].indexOf(path);
  return (
    <>
      <StatusBar style="light" />
      <Slide index={page}>
        <Slot />
      </Slide>
    </>
  );
}
