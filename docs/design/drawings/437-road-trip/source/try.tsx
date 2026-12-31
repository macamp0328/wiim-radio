// The real page, opened at the road trip on the public site's sample set, for one-file.mjs. Silent.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OnAirSample } from '../../../../../web/src/api';
import { Shell } from '../../../../../web/src/shell/Shell';
import { deckFonts } from '../../../../../web/src/theme/fonts';
import { watchPixelRatio } from '../../../../../web/src/theme/pixel';
import '../../../../../web/src/theme/theme.css';
import '../../../../../web/src/shell/shell.css';

const root = document.getElementById('root') as HTMLElement;
location.hash = '#/road';
watchPixelRatio();
void deckFonts().then(() =>
  createRoot(root).render(
    <StrictMode>
      <OnAirSample set="hosted">
        <Shell />
      </OnAirSample>
    </StrictMode>,
  ),
);
