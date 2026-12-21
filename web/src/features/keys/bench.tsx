import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import Keys from './index';

/** The tray as the deck gives it: a box of a set height, the tray filling it and scrolling inside. */
function Deck({ children, height }: { children: ReactNode; height: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height, minHeight: 0 }}>{children}</div>
  );
}

const tray = (height = 640) => (
  <Deck height={height}>
    <Keys />
  </Deck>
);

export default defineBench({
  title: 'keys',
  states: [
    { name: 'House: 13 stations, one latched', sample: 'house', render: () => tray() },
    {
      name: 'Padded: 18 stations, the next row peeks',
      sample: 'padded',
      render: () => tray(),
    },
    { name: 'Stopped: no key is down', sample: 'stopped', render: () => tray() },
    {
      name: 'Switching: tap another key for the busy toast',
      sample: 'switching',
      render: () => tray(),
    },
    { name: 'Stale: two feeds are late', sample: 'stale', render: () => tray() },
    { name: 'Down: one feed unavailable', sample: 'down', render: () => tray() },
    {
      name: 'Programme: a show name over the feed\u2019s own line (WXPN), or alone (WUNC)',
      sample: 'house',
      render: () => tray(400),
    },
  ],
});
