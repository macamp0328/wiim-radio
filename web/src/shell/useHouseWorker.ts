// The Mac's offline page: `/sw.js` is the dashboard's own service worker (house/dashboard.py), which
// answers only a page load that cannot reach the Mac, and keeps nothing. A hosted site has no such
// worker, so it is asked for only where there are streamers ("in the house"), and only where the
// browser allows one (https, or localhost).
import { useEffect } from 'react';
import { useOnAir } from '../api';

export function useHouseWorker(): void {
  const { inHouse } = useOnAir();
  useEffect(() => {
    if (!inHouse || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, [inHouse]);
}
