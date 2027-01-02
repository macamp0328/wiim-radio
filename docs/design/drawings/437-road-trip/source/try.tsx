// The real page, opened at the road trip on the public site's sample set, for one-file.mjs. Silent.
// A key of its own at the top opens the ride again, with nothing on or with a station on, because that
// decides where the bike stands (Miles, 1 Jan 2027).
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OnAirSample, type Station, sampleSet } from '../../../../../web/src/api';
import { Shell } from '../../../../../web/src/shell/Shell';
import { deckFonts } from '../../../../../web/src/theme/fonts';
import { watchPixelRatio } from '../../../../../web/src/theme/pixel';
import '../../../../../web/src/theme/theme.css';
import '../../../../../web/src/shell/shell.css';

// The Drop joined after the sample was recorded (24 Dec 2026): it is here as onair/stations.py has it, and
// with no song, because none was recorded.
const DROP: Station = {
  slot: 18,
  preset: false,
  name: 'The Drop 104.7',
  city: 'Denver',
  tag: 'Hip-hop / R&B',
  quality: '128k AAC',
  page_quality: '128k AAC',
  url: 'https://kuvo.streamguys1.com/kuvohd2-aac-128',
  logo: '',
  look: {
    hue: 109,
    lightness: 0.82,
    pulse: { kind: 'beat', period: 1.7 },
    lat: 39.74,
    lon: -104.99,
    zone: 'America/Denver',
    frequency: 104.7,
    signal: true,
  },
  stale: false,
};
/** A made-up home, far from any station, so that it is plain when the ride opens there. */
const HOME = { lat: 39.1, lon: -94.58, city: 'Kansas City' };
/** The sample, with KEXP on or with nothing on. */
function sample(on: boolean) {
  const set = sampleSet('hosted');
  set.now.listener = HOME;
  set.now.stations.push(DROP);
  const kexp = set.now.stations.find((st) => st.name.startsWith('KEXP'));
  if (on && kexp) set.phone = { slot: kexp.slot, status: 'playing' };
  return set;
}

function Try() {
  const [open, setOpen] = useState(true);
  const [go, setGo] = useState(() => ({ times: 0, set: sample(false) }));
  const start = (on: boolean) => {
    location.hash = '#/road';
    setGo({ times: go.times + 1, set: sample(on) });
    setOpen(false);
  };
  return (
    <>
      <OnAirSample key={go.times} set={go.set}>
        <Shell />
      </OnAirSample>
      {open ? (
        <div className="try-card">
          <p>To try out: the real screen, with sample songs and no sound. Where shall it open?</p>
          <button type="button" onClick={() => start(false)}>
            Nothing on: at home
          </button>
          <button type="button" onClick={() => start(true)}>
            KEXP on: in Seattle
          </button>
          <p>Home is made up here: Kansas City. On the real page it is yours.</p>
        </div>
      ) : (
        <button type="button" className="try-again" onClick={() => setOpen(true)}>
          Starts
        </button>
      )}
    </>
  );
}

const root = document.getElementById('root') as HTMLElement;
location.hash = '#/road';
watchPixelRatio();
void deckFonts().then(() =>
  createRoot(root).render(
    <StrictMode>
      <Try />
    </StrictMode>,
  ),
);
