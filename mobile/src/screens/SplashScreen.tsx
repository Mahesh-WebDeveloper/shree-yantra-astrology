import { useEffect, useState } from 'react';
import { getStartRoute } from '../lib/auth';
import { useLaunchFlight } from '../components/LaunchFlight';

export function SplashScreen({ navigation }: any) {
  const { prepare, inkReady } = useLaunchFlight();
  const [destination, setDestination] = useState<string>();
  useEffect(() => {
    let active = true;
    getStartRoute().catch(() => 'LanguageSelect').then(route => {
      if (active) setDestination(route);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!destination || !inkReady) return;
    prepare(destination === 'Main');
    navigation.replace(destination, destination === 'Main' ? { launchFlight: true } : undefined);
  }, [destination, inkReady, navigation, prepare]);
  return null;
}
