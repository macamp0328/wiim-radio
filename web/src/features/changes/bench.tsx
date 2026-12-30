import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import { ChangesRow } from './ChangesRow';
import { CHANGES, type Change } from './entries';
import Changes from './index';

// The screen as the shell frames it.
const screen = (changes?: readonly Change[]) => () => (
  <div style={{ height: 780 }}>
    <ScreenFrame title={SCREENS.changes.title}>
      <Changes changes={changes} />
    </ScreenFrame>
  </div>
);

/** As long as the release lets an entry be: a title of 8 words, two lines of 20. */
const LONGEST: Change = {
  date: '2026-09-30',
  version: 'v1',
  title: 'Everything about everything everywhere sounds considerably different throughout',
  lines: [
    'Broadcasting organisations everywhere occasionally rearrange programmes without announcing anything whatsoever, therefore listeners discover unexpected conversations between favourite recordings during breakfast.',
    'Afterwards somebody apologises, somewhere, eventually.',
  ],
};

export default defineBench({
  title: 'changes',
  states: [
    { name: 'The list', render: screen() },
    { name: 'One entry', render: screen(CHANGES.slice(0, 1)) },
    { name: 'The longest there can be', render: screen([LONGEST]) },
    { name: 'None yet', render: screen([]) },
    { name: 'Wide', width: 'fit', render: screen() },
    { name: 'Its row in More', render: () => <ChangesRow /> },
  ],
});
