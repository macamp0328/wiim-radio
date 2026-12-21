import { lazy, type ReactNode, Suspense } from 'react';
import { features } from './features';
import { hrefFor, type Route, SCREEN_NAMES } from './routes';
import { useHashRoute } from './useHashRoute';

const Bench = lazy(() => import('../bench/Bench'));

const { Light, Keys, Strip, Player, BottomKeys, Tuning, Wide } = {
  Light: features.light,
  Keys: features.keys,
  Strip: features.strip,
  Player: features.player,
  BottomKeys: features.bottomKeys,
  Tuning: features.tuning,
  Wide: features.wide,
};

function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="shell-screen" aria-label={title}>
      <a className="shell-back" href={hrefFor({ name: 'deck' })}>
        Back to the deck
      </a>
      {children}
    </section>
  );
}

function Deck() {
  return (
    <main className="shell-deck" aria-label="Deck">
      <Keys />
      <Strip />
      <Player />
      <BottomKeys />
      <div className="shell-tuning-slot">
        <Tuning />
      </div>
      <div className="shell-wide-slot">
        <Wide />
      </div>
      <nav className="shell-links" aria-label="Every screen">
        {SCREEN_NAMES.map((name) => (
          <a key={name} href={hrefFor({ name })}>
            {name}
          </a>
        ))}
        <a href={hrefFor({ name: 'bench', id: 'all' })}>bench</a>
      </nav>
    </main>
  );
}

function View({ route }: { route: Route }) {
  switch (route.name) {
    case 'deck':
      return <Deck />;
    case 'last10':
      // Last 10 slides in as a sheet over the deck (screen D).
      return (
        <Screen title="Last 10">
          <features.last10 slot={route.slot} />
        </Screen>
      );
    case 'more':
      return (
        <Screen title="More">
          <features.more />
        </Screen>
      );
    case 'status':
      return (
        <Screen title="Status">
          <features.status />
        </Screen>
      );
    case 'saved':
      return (
        <Screen title="Saved songs">
          <features.saved />
        </Screen>
      );
    case 'youtube':
      return (
        <Screen title="YouTube Music">
          <features.youtube />
        </Screen>
      );
    case 'map':
      return (
        <Screen title="Signal map">
          <features.map />
        </Screen>
      );
    case 'guide':
      return (
        <Screen title="Guide">
          <features.guide />
        </Screen>
      );
    case 'screensaver':
      return (
        <Screen title="Screensaver">
          <features.screensaver />
        </Screen>
      );
    case 'bench':
      return (
        <Suspense fallback={<p>Loading the bench...</p>}>
          <Bench id={route.id} />
        </Suspense>
      );
  }
}

/** The frame: the header (with the ON AIR light), the screen stack, and the slots of the wide layout. */
export function Shell() {
  const route = useHashRoute();
  return (
    <div className="shell">
      <header className="shell-header">
        <Light />
        <a className="shell-title" href={hrefFor({ name: 'deck' })}>
          On Air
        </a>
        <a className="shell-more" href={hrefFor({ name: 'more' })}>
          More
        </a>
      </header>
      <View route={route} />
    </div>
  );
}
