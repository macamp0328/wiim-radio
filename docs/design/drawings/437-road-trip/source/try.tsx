// The real page, opened at the road trip on the public site's sample set, for one-file.mjs. Silent.
import { StrictMode } from 'react';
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
const set = sampleSet('hosted');
set.now.stations.push(DROP);

const root = document.getElementById('root') as HTMLElement;
location.hash = '#/road';
watchPixelRatio();
void deckFonts().then(() =>
  createRoot(root).render(
    <StrictMode>
      <OnAirSample set={set}>
        <Shell />
      </OnAirSample>
    </StrictMode>,
  ),
);
