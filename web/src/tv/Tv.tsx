import { useSyncExternalStore } from 'react';
import { OnAirProvider, type Store, useOnAir } from '../api';
import { SITE_NAME } from '../api/site';
import Screensaver, { type TvLook } from '../features/screensaver';
import { PlainCard } from '../features/screensaver/PlainCard';
import type { Desk } from './desk';
import { Guard } from './Guard';
import { tvLook } from './words';

function useLook(desk: Desk): TvLook {
  const onAir = useOnAir();
  const view = useSyncExternalStore(desk.subscribe, desk.get);
  return tvLook(view, onAir);
}

function Screen({ desk }: { desk: Desk }) {
  return <Screensaver tv={useLook(desk)} />;
}

function Card({ desk }: { desk: Desk }) {
  return <PlainCard look={useLook(desk)} />;
}

/** The last resort: the name of what is asked for, from nothing that drawing could trip on. */
function Bare({ desk }: { desk: Desk }) {
  const { name } = useSyncExternalStore(desk.subscribe, desk.get);
  return <p className="plain-bare">{name ?? SITE_NAME}</p>;
}

export interface TvProps {
  store: Store;
  desk: Desk;
  /** This browser cannot draw the screensaver. */
  plain?: boolean;
  /** Drawing something failed. */
  onFault?: (what: string) => void;
}

/**
 * The whole of the TV's page, on this page's own store, with nothing to press: the screensaver, or
 * the plain card where the browser is too old for it or drawing it failed. The sound is not drawn, so
 * it goes on whatever happens here.
 */
export function Tv({ store, desk, plain = false, onFault }: TvProps) {
  const card = (
    <Guard fallback={<Bare desk={desk} />} onFault={onFault}>
      <Card desk={desk} />
    </Guard>
  );
  return (
    <OnAirProvider store={store}>
      {plain ? (
        card
      ) : (
        <Guard fallback={card} onFault={onFault}>
          <Screen desk={desk} />
        </Guard>
      )}
    </OnAirProvider>
  );
}
