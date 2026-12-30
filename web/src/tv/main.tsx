// The page a TV opens when somebody casts to it (#334): `/tv` on the public site. It is a page of its
// own beside the ordinary one, and only the hosted build has it (vite.config.ts).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient, createStore } from '../api';
import { lacks } from '../features/screensaver/needs';
import { deckFonts, warmHandwriting } from '../theme/fonts';
import { watchPixelRatio } from '../theme/pixel';
import '../theme/theme.css';
import './tv.css';
import { createDesk } from './desk';
import { createReceiverLink, isCastDevice } from './link';
import { createTvSpeaker } from './speaker';
import { Tv } from './Tv';

function start(root: HTMLElement): void {
  const audio = createTvSpeaker();
  const store = createStore({
    client: createClient(),
    audio,
    // It remembers nothing and knows no other tab, so it can never start a station by itself.
    storage: null,
    tabs: null,
    reloaded: true,
  });
  // What became of the screen, at the head of the diary (tools/cast_trail.py).
  const screen: string[] = [];
  const note = (what: string) => {
    if (screen.length < 10)
      screen.push(`${new Date().toISOString().slice(11, 23)} - screen ${what}`);
  };
  const missing = lacks();
  if (missing.length) note(`plain card, this browser has no ${missing.join(', ')}`);
  const desk = createDesk({
    store,
    link: createReceiverLink(),
    trail: () => [...screen, ...audio.trail()],
  });
  watchPixelRatio();
  warmHandwriting();
  void deckFonts().then(() =>
    createRoot(root).render(
      <StrictMode>
        <Tv
          store={store}
          desk={desk}
          plain={missing.length > 0}
          onFault={(what) => note(`failed: ${what}`)}
        />
      </StrictMode>,
    ),
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('tv.html has no #root');
if (isCastDevice(navigator.userAgent)) start(root);
// Somebody typed the address: the radio is next door. Nothing is asked of Google.
else window.location.replace('./');
