import { useSyncExternalStore } from 'react';
import { OnAirProvider, type Store, useOnAir } from '../api';
import Screensaver from '../features/screensaver';
import type { Desk } from './desk';
import { tvLook } from './words';

function Screen({ desk }: { desk: Desk }) {
  const onAir = useOnAir();
  const view = useSyncExternalStore(desk.subscribe, desk.get);
  return <Screensaver tv={tvLook(view, onAir)} />;
}

/** The whole of the TV's page: the screensaver, on this page's own store, with nothing to press. */
export function Tv({ store, desk }: { store: Store; desk: Desk }) {
  return (
    <OnAirProvider store={store}>
      <Screen desk={desk} />
    </OnAirProvider>
  );
}
