// The shell mounts every feature by a fixed path: src/features/<name>/index.tsx, default export,
// and a few extra named exports for the slots that belong to a feature but sit somewhere else
// (the header's More key). A feature replaces the stub in its own
// folder and keeps its export names; nothing here changes. The contract is in web/README.md.
import Auth from '../features/auth';
import BottomKeys from '../features/bottom-keys';
import Changes from '../features/changes';
import Figures from '../features/figures';
import Guide from '../features/guide';
import Keys from '../features/keys';
import Knobs from '../features/knobs';
import Last10 from '../features/last10';
import Light from '../features/light';
import MapScreen from '../features/map';
import More, { CastButton, MoreKey } from '../features/more';
import Player from '../features/player';
import Saved from '../features/saved';
import Screensaver, { ScreensaverWatch } from '../features/screensaver';
import Stations from '../features/stations';
import Status from '../features/status';
import Strip from '../features/strip';
import Tuning from '../features/tuning';
import Welcome from '../features/welcome';
import Wide from '../features/wide';

export const features = {
  auth: Auth,
  light: Light,
  keys: Keys,
  strip: Strip,
  player: Player,
  bottomKeys: BottomKeys,
  tuning: Tuning,
  wide: Wide,
  last10: Last10,
  guide: Guide,
  more: More,
  map: MapScreen,
  screensaver: Screensaver,
  status: Status,
  saved: Saved,
  knobs: Knobs,
  stations: Stations,
  changes: Changes,
  figures: Figures,
  welcome: Welcome,
};

/** Named exports a feature adds for a slot of the header. */
export const slots = {
  /** The More key, top right of the header. Owned by #76 (more). */
  moreKey: MoreKey,
  /** Google's Cast button (#334), left of More, and at the head of each screen that `casts` (screens.ts). Nothing where a page cannot cast. */
  castButton: CastButton,
};

/** Named exports that draw nothing and only watch: the shell mounts each once, beside the page. */
export const watchers = {
  /** Starts the screensaver when idle. Owned by #82 (screensaver). */
  screensaver: ScreensaverWatch,
};
