import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './shell/Shell';
import { warmHandwriting } from './theme/fonts';
import { watchPixelRatio } from './theme/pixel';
import './theme/theme.css';
import './shell/shell.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');
watchPixelRatio();
warmHandwriting();
createRoot(root).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);
