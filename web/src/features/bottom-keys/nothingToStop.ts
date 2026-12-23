import type { useOnAir } from '../../api';

/**
 * Is there truly nothing to stop? Only then does Stop fade (like Save and Share with no song).
 * Any doubt keeps it lit: something playing, a switch or a tuning underway, this phone still
 * connecting, a Stop being sent, and every moment the page is not sure (the first answer not in
 * yet, the server not answering, an answer that is old).
 */
export function nothingToStop(o: ReturnType<typeof useOnAir>): boolean {
  const sure = o.ready && o.connection === 'ok' && !o.refreshing;
  const busy = o.stations.some((s) => s.playing || s.tuning);
  return (
    sure &&
    !o.canStop &&
    !o.stopping &&
    !o.playing &&
    !o.switching &&
    !o.starting &&
    !o.houseLive &&
    !o.phoneLive &&
    !busy
  );
}
