// The page a TV opens when somebody casts to it (#334): `/tv` on the public site. It is a page of its
// own beside the ordinary one, and only the hosted build has it (vite.config.ts).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient, createStore } from '../api';
import { deckFonts, warmHandwriting } from '../theme/fonts';
import { watchPixelRatio } from '../theme/pixel';
import '../theme/theme.css';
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
  const desk = createDesk({ store, link: createReceiverLink(), trail: audio.trail });
  watchPixelRatio();
  warmHandwriting();
  void deckFonts().then(() =>
    createRoot(root).render(
      <StrictMode>
        <Tv store={store} desk={desk} />
      </StrictMode>,
    ),
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('tv.html has no #root');
if (isCastDevice(navigator.userAgent)) start(root);
// Somebody typed the address: the radio is next door. Nothing is asked of Google.
else window.location.replace('./');
