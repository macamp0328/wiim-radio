import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import { GuideList } from '../guide/GuideList';
import Keys from '../keys';
import Strip from '../strip';
import { Letter, type LetterProps } from './Letter';
import type { Layout } from './lay';
import { WelcomeRow } from './WelcomeRow';

const nothing = () => {};

/** The boxes of the shell that the letter looks for, in a room of their own size. */
function Room({ layout, children }: { layout: Layout; children: ReactNode }) {
  const column = layout !== 'upright';
  const high = layout === 'side' ? 374 : 760;
  // A transform makes the room the page for everything that is fixed inside it.
  const room = { position: 'relative', height: high, transform: 'translateZ(0)' } as const;
  const strip = (
    <div className="shell-strip" style={{ flex: 'none' }}>
      <Strip />
    </div>
  );
  if (!column)
    return (
      <div
        style={{
          ...room,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          padding: '56px 12px 76px',
        }}
      >
        <div className="shell-tray">
          <Keys />
        </div>
        {strip}
        {children}
      </div>
    );
  return (
    <div style={{ ...room, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 400 }}>
      {layout === 'side' ? strip : null}
      <div className="shell-side" style={{ flex: 1 }}>
        <GuideList />
      </div>
      {children}
    </div>
  );
}

const letter =
  (layout: Layout, more: Partial<LetterProps> = {}) =>
  () => (
    <Room layout={layout}>
      <Letter
        count={18}
        layout={layout}
        live={false}
        covered={false}
        tucked={false}
        creature
        still={false}
        onClose={nothing}
        onGone={nothing}
        {...more}
      />
    </Room>
  );

export default defineBench({
  title: 'welcome',
  states: [
    { name: 'Arriving', sample: 'hosted', render: letter('upright', { held: 'arriving' }) },
    { name: 'The correction', sample: 'hosted', render: letter('upright', { held: 'correcting' }) },
    { name: 'At rest (it plays once first)', sample: 'hosted', render: letter('upright') },
    { name: 'Reduce motion', sample: 'hosted', render: letter('upright', { still: true }) },
    {
      name: 'Little figures switched off',
      sample: 'hosted',
      render: letter('upright', { creature: false }),
    },
    { name: 'On its side', sample: 'hosted', render: letter('side', { still: true }) },
    { name: 'Wide', sample: 'hosted', render: letter('wide', { still: true }), width: 'wide' },
    { name: 'The row in More', sample: 'hosted', render: () => <WelcomeRow /> },
  ],
});
