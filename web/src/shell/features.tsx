// The shell mounts every feature by a fixed path: src/features/<name>/index.tsx, default export,
// and a few extra named exports for the slots that belong to a feature but sit somewhere else
// (the header's keys). A feature replaces the stub in its own
// folder and keeps its export names; nothing here changes. The contract is in web/README.md.
import Auth from '../features/auth';
import BottomKeys from '../features/bottom-keys';
import Guide from '../features/guide';
import Keys, { SizeKey } from '../features/keys';
import Last10 from '../features/last10';
import Light from '../features/light';
import MapScreen from '../features/map';
import More, { MoreKey } from '../features/more';
import Player, { PlayerSwitch } from '../features/player';
import Saved from '../features/saved';
import Screensaver, { ScreensaverWatch } from '../features/screensaver';
import Status from '../features/status';
import Strip from '../features/strip';
import Tuning from '../features/tuning';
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
};

/** Named exports a feature adds for a slot of the header. */
export const slots = {
  /** The More key, top right of the header. Owned by #76 (more). */
  moreKey: MoreKey,
  /** The bigger station keys (#346), left of the More key. Owned by the keys. */
  sizeKey: SizeKey,
  /** The House or This phone switch, right of the More key. Owned by #72 (player). */
  playerSwitch: PlayerSwitch,
};

/** Named exports that draw nothing and only watch: the shell mounts each once, beside the page. */
export const watchers = {
  /** Starts the screensaver when idle. Owned by #82 (screensaver). */
  screensaver: ScreensaverWatch,
};
