import { defineBench } from '../../bench/types';
import Auth from './index';
import type { Lock, LockSays } from './useLock';

const lock = (says: LockSays, busy = false): Lock => ({
  phase: 'locked',
  attr: 'locked',
  busy,
  says,
  submit: async () => {},
  tray: {},
});

/** The panel as it lies on the deck; the deck asleep under it is the page itself with ?sample=locked. */
const panel = (says: LockSays, busy?: boolean) => () => (
  <div style={{ position: 'relative', height: 260 }}>
    <Auth lock={lock(says, busy)} />
  </div>
);

export default defineBench({
  title: 'auth',
  states: [
    { name: 'Empty', sample: 'hosted', render: panel('nothing') },
    { name: 'Checking', sample: 'hosted', render: panel('nothing', true) },
    { name: 'Wrong password', sample: 'hosted', render: panel('wrong') },
    { name: 'Too many tries', sample: 'hosted', render: panel('later') },
    { name: 'No connection', sample: 'hosted', render: panel('offline') },
    { name: 'Ran out while playing', sample: 'phone', render: panel('nothing') },
  ],
});
