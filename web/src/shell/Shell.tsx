import { lazy, type ReactNode, Suspense, useLayoutEffect, useRef } from 'react';
import { useOnAir } from '../api';
import { type Lock, useLock } from '../features/auth/useLock';
import { CornerStop } from '../features/bottom-keys/StopKey';
import { useSizeAttribute } from '../features/keys/size';
import { knobsShown } from '../features/knobs/shown';
import { Last10Sheet } from '../features/last10/Last10Sheet';
import { ScreenFrame, useMediaQuery, useMotionAttribute } from '../theme';
import { useFocusRing } from '../theme/focusRing';
import { useSoundLoading } from '../theme/sounds';
import { features, slots, watchers } from './features';
import { closing, opened } from './fold';
import { parseHash, type Route } from './routes';
import { SCREENS, type StackedScreen, stackedScreen } from './screens';
import { ToastHost } from './ToastHost';
import { useFreshPage } from './useFreshPage';
import { useHashRoute } from './useHashRoute';
import { useHouseWorker } from './useHouseWorker';
import { closeSheet, openedFrom, useScreenNav } from './useScreenNav';

const Bench = lazy(() => import('../bench/Bench'));

/**
 * From this width up the page is the wide layout: the deck on the left (the same one, keys over
 * strip over controls) and a thinner column of more to know on the right. A phone on its side is
 * too short for one column, so it is laid out that way too, with the strip at the top of the
 * column (shell.css places them; the slots are the same). A small phone on its side is under
 * 700 px wide (#350), and no upright phone is as wide as this.
 */
export const WIDE_QUERY = '(min-width: 900px), (min-width: 560px) and (max-height: 480px)';

/** A wide layout with a column too narrow for the map (a small phone on its side, #350). */
export const NARROW_QUERY = '(max-width: 699px)';

/** The feature that draws the body of a stacked screen. `quiet`: the deck beside it speaks. */
function ScreenBody({ name, quiet }: { name: StackedScreen; quiet?: boolean }) {
  switch (name) {
    case 'more':
      return <features.more />;
    case 'status':
      return <features.status />;
    case 'saved':
      return <features.saved />;
    case 'map':
      return <features.map quiet={quiet} />;
    case 'guide':
      return <features.guide />;
    case 'screensaver':
      return <features.screensaver />;
    case 'knobs':
      return <features.knobs />;
    case 'road':
      return <features.road />;
    case 'changes':
      return <features.changes />;
  }
}

/** A screen in its frame (heading, scrolling body, back crumb). */
function FramedScreen({ name, quiet }: { name: StackedScreen; quiet?: boolean }) {
  const spec = SCREENS[name];
  const frame = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const screen = frame.current;
    if (!screen) return;
    opened(screen, name);
    return () => closing(screen, name, () => window.location.hash || '#/');
  }, [name]);
  return (
    <ScreenFrame
      ref={frame}
      title={spec.title}
      aside={spec.aside}
      backHref={spec.back?.href}
      backLabel={spec.back?.label}
      corner={spec.casts && !quiet ? <slots.castButton small /> : undefined}
      bare={spec.bare}
    >
      <ScreenBody name={name} quiet={quiet} />
    </ScreenFrame>
  );
}

/** The slot of every piece of the deck, in the order it sits on the page. */
function Deck({ covered, lock }: { covered: boolean; lock: Lock }) {
  const shut = lock.phase === 'locked';
  return (
    <div className="shell-deck-col" inert={covered}>
      <header className="shell-header">
        <div className="shell-slot shell-light" data-slot="light">
          <features.light warming={lock.busy || undefined} />
        </div>
        <div className="shell-slot shell-cast" data-slot="cast-button" inert={shut}>
          <slots.castButton />
        </div>
        <div className="shell-slot shell-more" data-slot="more-key" inert={shut}>
          <slots.moreKey />
        </div>
      </header>
      <main className="shell-deck" aria-label="Deck" tabIndex={lock.attr ? -1 : undefined}>
        <div className="shell-slot shell-tray" data-slot="keys" {...lock.tray}>
          <features.keys />
        </div>
        <div className="shell-slot shell-strip" data-slot="strip" inert={shut}>
          <features.strip />
        </div>
        <div className="shell-slot shell-bottom" data-slot="bottom-keys" inert={shut}>
          <features.bottomKeys />
        </div>
      </main>
      {/* A layer over the whole deck, out of the way of taps: this phone's audio (player) and
          the tuning-in show (tuning) live here. Each draws only what it needs. */}
      <div className="shell-engine" data-slot="engine">
        <div className="shell-engine-slot" data-slot="player">
          <features.player covered={covered} />
        </div>
        <div className="shell-engine-slot" data-slot="tuning">
          <features.tuning />
        </div>
      </div>
    </div>
  );
}

/** The screen Last 10 was opened over, if any: the sheet lies on it, and closes back to it. */
function screenUnderSheet(): StackedScreen | null {
  const from = openedFrom();
  return from ? stackedScreen(parseHash(from)) : null;
}

function Page({ route: asked }: { route: Exclude<Route, { name: 'bench' }> }) {
  // A hosted site that wants its password (features/auth) shows the deck asleep, whatever the address.
  const lock = useLock();
  useHouseWorker();
  useFreshPage();
  const { publicSite } = useOnAir();
  // The public site has no saved songs yet (#95) and not yet the two knobs (#275), so their addresses
  // show the deck there.
  const toDeck =
    lock.phase === 'locked' ||
    (publicSite && asked.name === 'saved') ||
    (asked.name === 'knobs' && !knobsShown(publicSite));
  const route: typeof asked = toDeck ? { name: 'deck' } : asked;
  const wide = useMediaQuery(WIDE_QUERY);
  const narrow = useMediaQuery(NARROW_QUERY);
  const sheet = route.name === 'last10' ? route : null;
  const screen = sheet ? screenUnderSheet() : stackedScreen(route);
  // Focus, Escape and the Back button, for every screen and the sheet.
  const view = sheet ? 'last10' : (screen ?? 'deck');
  useScreenNav(view);
  // The full Guide is a timeline, too wide for the column: it covers a wide window as it does a
  // phone. So does the map where the column is narrow, or its stations lie on one another. The other
  // screens open in the column, with the deck still in reach. The screensaver covers every window from
  // one place, so a phone that is turned keeps it as it is (its map, its cover, its keyboard).
  // The road trip is ridden, and wants all the room there is.
  const full =
    screen === 'guide' ||
    screen === 'screensaver' ||
    screen === 'road' ||
    (screen === 'map' && narrow);
  const stacked = screen && (!wide || full) ? screen : null;
  // Stacked screens cover the deck. Last 10
  // covers a phone; on a wide window it lies in the column, and the deck stays in reach.
  const covered = Boolean(stacked) || (!wide && Boolean(sheet || screen));
  // How many keys the deck's row has, which says how wide Stop is (no Save on the public site,
  // and no Guide beside the column, where this is not asked).
  const keys = publicSite ? 4 : 5;

  return (
    <div
      className="shell"
      data-wide={wide ? 'true' : 'false'}
      data-lock={lock.attr}
      data-stop={covered ? keys : undefined}
    >
      <Deck lock={lock} covered={covered} />
      {/* The little figures (#277): a layer of their own, which decides by itself whether to be there. */}
      <features.figures />
      {/* A letter for somebody who has never been here (#571), on the public site: the same. */}
      <features.welcome wide={wide} />
      <features.auth lock={lock} />
      {wide ? (
        <aside
          className="shell-side"
          aria-label="Side panel"
          data-slot="wide"
          inert={Boolean(sheet) || Boolean(stacked)}
        >
          {lock.phase === 'locked' ? null : (
            <features.wide
              screen={stacked ? null : screen}
              renderScreen={(name: StackedScreen): ReactNode => (
                <FramedScreen key={name} name={name} quiet />
              )}
            />
          )}
        </aside>
      ) : null}
      {stacked ? (
        <div className="shell-overlay" data-slot="screen" inert={Boolean(sheet)}>
          {/* Keyed, so each screen is a new region: focus and a screen reader start on it. */}
          <FramedScreen key={stacked} name={stacked} />
        </div>
      ) : null}
      {/* Always here: it stays on the page until its paper is back in the key it came from. */}
      {/* Never modal: Stop stays in reach outside it (#237), and on a phone the deck is inert. */}
      <Last10Sheet at={sheet} onClose={closeSheet} beside>
        {(slot) => (
          <div data-slot="last10" data-of={slot}>
            <features.last10 slot={slot} />
          </div>
        )}
      </Last10Sheet>
      {/* Over whatever covers the deck: the same Stop, in the same corner (#237). */}
      {covered ? <CornerStop keys={keys} saver={screen === 'screensaver'} /> : null}
      {/* Draws nothing: it starts the screensaver when the page is left alone. */}
      <watchers.screensaver />
    </div>
  );
}

/**
 * The frame of the whole page. It owns every slot, so a feature never edits it:
 *
 *   header      light (left), More key (right)
 *   deck        the tray of station keys, the strip, the row of bottom keys
 *   engine      a layer over the deck for the player and the tuning-in show
 *   screens     stack over the deck with a back crumb (#/more, #/map ...), or fill the column of
 *               a wide window (the full Guide still covers it)
 *   sheet       Last 10, a paper that comes out of a key and lies over the deck, or over the
 *               screen it was opened from; on a wide window it lies in the column
 *   toast       the one toast of the data layer, drawn under the header (ToastHost). Raise it
 *               with useOnAir().actions.toast(message, kind); there is no second way
 */
export function Shell() {
  useMotionAttribute();
  useSizeAttribute();
  useSoundLoading();
  useFocusRing();
  const route = useHashRoute();
  return (
    <>
      {route.name === 'bench' ? (
        <Suspense fallback={<p className="shell-loading">Loading the bench...</p>}>
          <Bench id={route.id} />
        </Suspense>
      ) : (
        <Page route={route} />
      )}
      <ToastHost />
    </>
  );
}
