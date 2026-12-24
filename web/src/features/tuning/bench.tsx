// One state per phase of the motion, on the three pieces that wear it. Only the two keys of the
// switch are drawn, not the whole tray: it is what changes, and it keeps the bench quick.
import { useEffect } from 'react';
import { OnAirSample } from '../../api';
import { defineBench } from '../../bench/types';
import { StationKey } from '../keys/StationKey';
import '../keys/keys.css';
import Light from '../light';
import Strip from '../strip';
import { type Tuning, TuningPreview, useTunedOnAir } from './index';

/** Slots in the samples: these states tune from The Current to WYEP. */
const FROM = 7;
const TO = 11;

/** The light, the strip and the two keys, as the motion plays across them. */
function Pieces({ still }: { still?: true }) {
  const { onAir, tuning } = useTunedOnAir();
  const keys = onAir.stations.filter((s) => s.slot === FROM || s.slot === TO);
  const tune = tuning.motion && tuning.phase !== 'idle' ? tuning.phase : undefined;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Light still={still} />
      <Strip />
      {/* the tray says how high a key is (keys.css) */}
      <div className="keys-tray">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 7,
            padding: '14px 8px 24px',
          }}
        >
          {keys.map((st) => (
            <div key={st.slot} className="keys-cell">
              <StationKey
                station={st}
                onTune={() => void onAir.actions.play(st.slot)}
                onLast10={() => {}}
                tune={st.slot === tuning.slot ? tune : undefined}
                waiting={onAir.switching !== null}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The pieces held at one moment of the motion. */
function At({ still, ...tuning }: Partial<Tuning> & Pick<Tuning, 'phase'> & { still?: true }) {
  return (
    <TuningPreview.Provider
      value={{ slot: TO, from: FROM, ...tuning, ...(still ? { motion: false } : {}) }}
    >
      <Pieces still={still} />
    </TuningPreview.Provider>
  );
}

/** A real switch on the sample, to watch as often as wanted: tap either key. */
function Live() {
  const { onAir } = useTunedOnAir();
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, so the state shows something
  useEffect(() => {
    void onAir.actions.play(TO);
  }, []);
  return <Pieces />;
}

export default defineBench({
  title: 'tuning',
  states: [
    { name: 'Tuning the house', sample: 'house', render: () => <At phase="tuning" /> },
    {
      name: 'Tuning this phone',
      sample: 'phone',
      render: () => <At phase="tuning" house={false} from={2} />,
    },
    {
      name: 'Locking on',
      sample: 'house',
      render: () => <At phase="locking" slot={FROM} from={TO} />,
    },
    { name: 'Too long: held still', sample: 'house', render: () => <At phase="waiting" /> },
    { name: 'Reduced motion', sample: 'house', render: () => <At phase="tuning" still /> },
    {
      name: 'Failed or stopped: the old station is back',
      sample: 'house',
      render: () => <At phase="idle" slot={null} from={null} />,
    },
    {
      name: 'Live: tap either key (a 2.6 s house switch)',
      render: () => (
        <OnAirSample set="house" switchMs={2600} latencyMs={120}>
          <Live />
        </OnAirSample>
      ),
    },
  ],
});
