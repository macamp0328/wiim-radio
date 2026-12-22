// The side panel of a wide window (#83, screens M and N): a Map or Guide switch, map first, the
// choice remembered on the device. The tucked-away screens (More, Status, Saved songs, YouTube
// Music) and the screensaver open here too, so the deck stays in view.
//
// The address wins while it names a view: the deck's Guide key (#/guide) and the Signal map row in
// More (#/map) are plain links, and on a wide window they turn this panel to that view.
import { type ReactNode, useEffect, useState } from 'react';
import { SCREENS, type StackedScreen } from '../../shell/screens';
import { GuideIcon, MapIcon } from '../../theme';
import Guide from '../guide';
import MapScreen from '../map';
import { JustPlayed } from './JustPlayed';
import { isView, readView, type View, writeView } from './view';
import './wide.css';

// The shell mounts this as the side panel, and only when the window is wide (WIDE_QUERY).
// Narrow, it is not mounted at all.
export interface WideProps {
  /** The screen the address bar names (`#/map` -> 'map'), or null on the deck itself. */
  screen?: StackedScreen | null;
  /** Draws a screen framed exactly as the narrow layout would, to show it in the side panel. */
  renderScreen?: (name: StackedScreen) => ReactNode;
  /** Only draw this view (the bench): nothing is read from the device or written to it. */
  preview?: View;
}

const VIEWS: readonly { view: View; word: string; Icon: typeof MapIcon }[] = [
  { view: 'map', word: 'MAP', Icon: MapIcon },
  { view: 'guide', word: 'GUIDE', Icon: GuideIcon },
];

export default function Wide({ screen = null, renderScreen, preview }: WideProps) {
  const [kept, setKept] = useState<View>(() => preview ?? readView());
  const named = isView(screen) ? screen : null;

  // A view named by the address is a choice too.
  useEffect(() => {
    if (!named || preview) return;
    setKept(named);
    writeView(named);
  }, [named, preview]);

  if (screen && !named) {
    const drawn = renderScreen?.(screen) ?? null;
    // The screensaver covers the whole window from here; this puts it over the deck's own layers.
    return screen === 'screensaver' ? <div className="wide-cover">{drawn}</div> : drawn;
  }

  const view = named ?? kept;

  const choose = (next: View) => {
    setKept(next);
    if (!preview) writeView(next);
    // The address still names the other view and would win: go back to the deck's address,
    // without adding a step for the Back button.
    if (named && named !== next) window.location.replace('#/');
  };

  return (
    <div className="wide">
      <fieldset className="wide-switch" aria-label="What the side shows">
        {VIEWS.map((v) => (
          <button
            key={v.view}
            type="button"
            className="wide-key"
            aria-pressed={view === v.view}
            onClick={() => choose(v.view)}
          >
            <v.Icon size={18} />
            {v.word}
          </button>
        ))}
      </fieldset>
      <section className="wide-body" data-view={view} aria-label={SCREENS[view].title}>
        {view === 'map' ? (
          <>
            <div className="wide-map">
              <MapScreen quiet />
            </div>
            <JustPlayed className="wide-played" />
          </>
        ) : (
          <Guide />
        )}
      </section>
    </div>
  );
}
