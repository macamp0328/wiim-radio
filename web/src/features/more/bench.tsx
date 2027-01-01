import { type CastPhase, CastSample, type CastSampleOptions, type CastView } from '../../api';
import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import Light from '../light';
import { CastButton } from './CastButton';
import { CastKey } from './CastRow';
import More, { MoreKey } from './index';

// The screen as the shell frames it on a phone, so the bench shows screen F whole.
const screen = () => (
  <div style={{ height: 844 }}>
    <ScreenFrame title={SCREENS.more.title} aside={SCREENS.more.aside}>
      <More />
    </ScreenFrame>
  </div>
);

/** More on the public site, with a cast held at one state (#334). */
const casting = (options: CastSampleOptions) => () => (
  <CastSample {...options}>{screen()}</CastSample>
);

type Look = Omit<CastView, 'there' | 'status' | 'name' | 'volume'>;
const LONG = 'The big television in the living room';
/** Every line the row can have, one under the other: with a short name, a long one and none. */
const looks: Look[] = [
  ...(['off', 'opening', 'connecting', 'moving', 'on', 'reconnecting'] as CastPhase[]).map(
    (phase) => ({ phase, tv: phase === 'connecting' ? null : 'Den TV', note: null }),
  ),
  ...(['moving', 'on', 'reconnecting'] as CastPhase[]).map((phase) => ({
    phase,
    tv: LONG,
    note: null,
  })),
  ...(
    [
      { kind: 'tap-again' },
      { kind: 'no-script' },
      { kind: 'no-answer', tv: 'Den TV' },
      { kind: 'could-not-play', tv: 'Den TV', station: 'KEXP 90.3' },
      { kind: 'could-not-play', tv: LONG, station: '104.5 Dave FM' },
      { kind: 'stopped', tv: 'Den TV' },
      { kind: 'unreachable', tv: 'Den TV' },
      { kind: 'unreachable', tv: LONG },
      { kind: 'old-tv', tv: 'Den TV' },
      { kind: 'last', tv: 'Den TV' },
    ] as Look['note'][]
  ).map((note) => ({ phase: 'off' as const, tv: null, note })),
];
const everyLine = () => (
  <div style={{ display: 'grid', gap: 6 }}>
    {looks.map((look) => (
      <CastKey
        key={JSON.stringify(look)}
        cast={{ ...look, status: null, name: null }}
        onTap={() => {}}
      />
    ))}
  </div>
);

/** The header with the Cast button in it, as the shell lays it out, and the head of a screen that has one. */
const heads = () => (
  <div style={{ display: 'grid', gap: 12 }}>
    {(['off', 'connecting', 'on'] as const).map((phase) => (
      <CastSample key={phase} phase={phase}>
        <header className="shell-header">
          <div className="shell-slot shell-light">
            <Light />
          </div>
          <div className="shell-slot shell-cast">
            <CastButton />
          </div>
          <div className="shell-slot shell-more">
            <MoreKey />
          </div>
        </header>
        {(['map', 'guide'] as const).map((name) => (
          <div key={name} style={{ height: 150 }}>
            <ScreenFrame
              title={SCREENS[name].title}
              aside={SCREENS[name].aside}
              corner={<CastButton small />}
            />
          </div>
        ))}
      </CastSample>
    ))}
  </div>
);

export default defineBench({
  title: 'more',
  states: [
    {
      name: 'The key',
      sample: 'house',
      render: () => (
        <div style={{ display: 'inline-block' }}>
          <MoreKey />
        </div>
      ),
    },
    { name: 'In the house', sample: 'house', render: screen },
    { name: 'A Mini off', sample: 'mini-off', render: screen },
    { name: 'A streamer needs a look', sample: 'needs-look', render: screen },
    { name: 'Without YouTube', sample: 'no-youtube', render: screen },
    { name: 'On the public site', sample: 'hosted', render: screen },
    { name: 'Casting: the button', sample: 'hosted', render: heads },
    { name: 'Casting: every line', sample: 'hosted', render: everyLine },
    { name: 'Casting: before', sample: 'hosted', render: casting({ phase: 'off' }) },
    { name: 'Casting: on a TV', sample: 'hosted', render: casting({ phase: 'on' }) },
    {
      name: 'Casting: a TV that a phone cannot turn',
      sample: 'hosted',
      render: casting({ phase: 'on', volume: 'fixed' }),
    },
    {
      name: 'Casting: looking for the TV',
      sample: 'hosted',
      render: casting({ phase: 'reconnecting' }),
    },
  ],
});
