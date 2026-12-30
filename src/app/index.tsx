import { privateBeta } from '@/lib/beta';
import { Redirect } from 'expo-router';
import LandingPage from '@/components/landing-page';

export default function Home() {
  return privateBeta ? <Redirect href="/login" /> : <LandingPage />;
}
