// The shell mounts every feature by a fixed path: src/features/<name>/index.tsx, default export.
// A feature replaces the stub in its own folder and keeps its export name; nothing here changes.
import BottomKeys from '../features/bottom-keys';
import Guide from '../features/guide';
import Keys from '../features/keys';
import Last10 from '../features/last10';
import Light from '../features/light';
import MapScreen from '../features/map';
import More from '../features/more';
import Player from '../features/player';
import Saved from '../features/saved';
import Screensaver from '../features/screensaver';
import Status from '../features/status';
import Strip from '../features/strip';
import Tuning from '../features/tuning';
import Wide from '../features/wide';
import YouTube from '../features/youtube';

export const features = {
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
  youtube: YouTube,
};
