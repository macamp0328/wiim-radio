// The road trip's screen: the canvas and its finger, the card with the labelled keys, and what a screen reader
// hears. Riding changes nothing that plays: only the Tune keys do.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  deviceWord,
  type StationRow,
  sounds,
  UNREACHABLE,
  UNREACHABLE_HOUSE,
  wearsTree,
} from '../../api';
import { Key, Readout, useReducedMotion, Well } from '../../theme';
import { songBox } from '../keys/what';
import { StationFace } from '../screensaver/faces/StationFace';
import { useTunedOnAir } from '../tuning';
import { type Land, roughShore } from './land';
import { howFar } from './near';
import { paint, type Shown } from './paint';
import { type Palette, paletteOf } from './palette';
import { draw, faceSvg, pictures } from './pictures';
import { type Bike, type Place, placesOf, startOf } from './places';
import { breathe, theLand } from './roads';
import { Trip } from './trip';
import { Waits } from './Waits';
import './road.css';

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
/** The roads are late when they have not come by now. Sooner than that nobody needs to be told. */
const LATE_MS = 1200;

/** A face looks the same for as long as this does. */
const faceKey = (st: Pick<StationRow, 'name' | 'look' | 'badges'>) =>
  `${st.name} ${st.look?.hue} ${st.look?.white} ${wearsTree(st)}`;

/** Asked for on every frame, so that only a change draws the card again. */
interface Around {
  /** Everyone in reach: the big key's first, then two more. */
  here: number[];
  /** With nobody in reach, whoever is nearest. */
  next: number | null;
}

/** Waits for the stations: where the ride starts, and all it draws, comes from them. */
export default function Road({ from }: { from?: Bike }) {
  const { stations, ready, connection, publicSite } = useTunedOnAir().onAir;
  if (!stations.length) {
    return (
      <Waits>
        <p>
          {ready && connection === 'down'
            ? publicSite
              ? UNREACHABLE
              : UNREACHABLE_HOUSE
            : 'Looking for the stations...'}
        </p>
      </Waits>
    );
  }
  return <Ride from={from} />;
}

function Ride({ from }: { from?: Bike }) {
  const { onAir } = useTunedOnAir();
  const { stations, playing: held, mode, switching, listener, actions } = onAir;
  const playing = held && sounds(held) ? held.slot : null;
  const still = useReducedMotion();
  const [land, setLand] = useState<Land | null>(null);
  const [roads, setRoads] = useState<'coming' | 'late' | 'lost'>('coming');
  const [around, setAround] = useState<Around>({ here: [], next: null });
  const [posing, setPosing] = useState(false);

  // Only where the stations are, and how they look: it holds still while songs change.
  const where = JSON.stringify(placesOf(stations));
  const places = useMemo(() => JSON.parse(where) as Place[], [where]);
  const faces = new Map(stations.map((st) => [st.slot, faceKey(st)]));
  const worn = [...faces.values()].join('|');

  const [{ trip, guess }] = useState(() => {
    const shore = roughShore();
    // The one being tuned in, if somebody came here in the middle of that.
    const on = stations.find((st) => st.tuning)?.slot ?? playing;
    const start = startOf(places, on, listener, shore);
    const made = new Trip(start.at, shore);
    if (from) Object.assign(made.bike, from, { face: Math.cos(from.turn) < 0 ? -1 : 1 });
    // Already here, so that the very first picture has its stations and its keys.
    made.places = places;
    return { trip: made, guess: { open: start.guess && !from, shore } };
  });
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const far = useRef<HTMLSpanElement>(null);
  const posed = useRef<HTMLDivElement>(null);
  /** Whose name is on the big key. */
  const told = useRef<number | null>(null);
  const shown = useRef<Shown[]>([]);
  /** The face the finger came down on. */
  const pressedFace = useRef<Shown | null>(null);
  const wake = useRef(() => {});
  // What a frame reads, always the newest.
  const now = useRef({ land, playing, faces });
  now.current = { land, playing, faces };

  // ---- the picture

  useLayoutEffect(() => {
    const [box, paper] = [stage.current, canvas.current];
    // A test has no canvas, and neither has it a layout.
    const ctx = typeof Path2D === 'undefined' ? null : paper?.getContext('2d', { alpha: false });
    if (!box || !paper) return;
    let [asked, timer, dpr] = [0, 0, 0];
    let said = '';
    let colours: Palette | null = null;

    const size = () => {
      const { width, height } = box.getBoundingClientRect();
      dpr = Math.min(3, window.devicePixelRatio || 1);
      if (!width || !height) return;
      trip.room = { wide: width, high: height };
      paper.width = Math.round(width * dpr);
      paper.height = Math.round(height * dpr);
    };
    /** The card: its keys by React, and only when they change. The miles run on by themselves. */
    const tell = () => {
      const here = trip.here.slice(0, 3).map((s) => s.slot);
      const next = here.length ? null : (trip.next?.slot ?? null);
      const word = `${here} ${next}`;
      if (word !== said) {
        said = word;
        setAround({ here, next });
      }
      const place = trip.here[0] ?? trip.next;
      const words = place ? howFar(trip.bike, place) : '';
      // Not before the key says whose miles they are.
      if (place?.slot === told.current && far.current && far.current.textContent !== words)
        far.current.textContent = words;
    };
    const frame = (time: number) => {
      asked = 0;
      // Whoever asked for this picture, the wait for the next begins again.
      window.clearTimeout(timer);
      if (dpr !== Math.min(3, window.devicePixelRatio || 1)) size();
      const next = trip.step(time);
      tell();
      if (ctx) {
        colours ??= paletteOf(paper);
        const { faces: looks, ...rest } = now.current;
        const faceOf = (s: Place) => pictures.get(looks.get(s.slot) ?? '');
        shown.current = paint({ ctx, colours, trip, dpr, now: time, faceOf, ...rest });
      }
      if (next === 'frame') again();
      else if (next !== null) timer = window.setTimeout(again, next);
    };
    // Nothing is drawn while nothing moves, nor behind another tab.
    const again = () => {
      window.clearTimeout(timer);
      if (!asked && !document.hidden) asked = requestAnimationFrame(frame);
    };
    const onHidden = () => {
      trip.releaseAll();
      if (!document.hidden) again();
    };
    const onBlur = () => trip.releaseAll();
    wake.current = again;
    size();
    frame(performance.now());

    const watcher =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            size();
            // At once: a canvas is empty when its size has changed.
            cancelAnimationFrame(asked);
            frame(performance.now());
          });
    watcher?.observe(box);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', onBlur);
    // The names wait for their letters.
    void document.fonts?.ready.then(again);
    return () => {
      wake.current = () => {};
      cancelAnimationFrame(asked);
      window.clearTimeout(timer);
      watcher?.disconnect();
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onBlur);
    };
  }, [trip]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: whatever the picture shows draws it again
  useLayoutEffect(() => {
    trip.places = places;
    trip.still = still;
    wake.current();
  }, [trip, places, still, playing, land, worn]);

  // Home that comes late still decides, until somebody has touched anything. So does a home on an island,
  // which only the true shore knows is land. After that nothing but riding moves the bike: not a station
  // that is tuned either.
  useLayoutEffect(() => {
    if (!guess.open || trip.touched) return;
    const start = startOf(places, null, listener, land?.by ?? guess.shore);
    if (start.guess) return;
    guess.open = false;
    trip.put(start.at, false);
    wake.current();
  }, [trip, guess, places, listener, land]);

  useLayoutEffect(() => {
    told.current = around.here[0] ?? around.next;
    wake.current();
  }, [around]);

  // ---- the roads

  const fetchRoads = useCallback(() => {
    setRoads('coming');
    const late = window.setTimeout(() => setRoads('late'), LATE_MS);
    let wanted = true;
    theLand()
      .then(
        (made) => {
          if (!wanted) return;
          trip.setLand(made.by);
          setLand(made);
        },
        () => wanted && setRoads('lost'),
      )
      .finally(() => window.clearTimeout(late));
    return () => {
      wanted = false;
      window.clearTimeout(late);
    };
  }, [trip]);
  useEffect(() => fetchRoads(), [fetchRoads]);

  // ---- the faces: on the page for a moment, unseen, and then as pictures

  // biome-ignore lint/correctness/useExhaustiveDependencies: a hat put on or a new station asks again
  useEffect(() => {
    if (![...now.current.faces.values()].every((key) => pictures.has(key))) setPosing(true);
  }, [worn]);
  useEffect(() => {
    const room = posed.current;
    if (!posing || !room) return;
    let wanted = true;
    void (async () => {
      for (const one of room.querySelectorAll<HTMLElement>('[data-face]')) {
        const { face = '', pose } = one.dataset;
        const pic = await draw(faceSvg(one, paletteOf(one).ink));
        if (pic) pictures.set(face, { ...pictures.get(face), [pose as 'rest' | 'sing']: pic });
        await breathe();
        if (!wanted) return;
        wake.current();
      }
      setPosing(false);
    })();
    return () => {
      wanted = false;
    };
  }, [posing]);

  // ---- tuning, by the same rules and words as the keys and the map

  const busy = mode === 'house' && switching !== null;
  const tune = useCallback(
    (st: StationRow) => {
      guess.open = false;
      if (mode === 'house' && switching) {
        if (switching.slot !== st.slot) actions.toast(`Switching to ${switching.name}`, 'warn');
        return;
      }
      if (!st.canPlay) {
        actions.toast(
          mode === 'house'
            ? 'The speakers are off or not answering'
            : `No stream to play for ${st.name} on this ${deviceWord()}`,
          'warn',
        );
        return;
      }
      void actions.play(st.slot);
    },
    [mode, switching, actions, guess],
  );
  const rowOf = (slot: number | null | undefined) => stations.find((st) => st.slot === slot);
  const main = rowOf(around.here[0]);
  const others = around.here.slice(1).flatMap((slot) => rowOf(slot) ?? []);
  const next = main ? undefined : rowOf(around.next);
  const goTo = useCallback(
    (slot: number) => {
      const place = trip.places.find((s) => s.slot === slot);
      if (!place) return;
      trip.rideTo(place, performance.now());
      wake.current();
    },
    [trip],
  );
  const shortOf = (st: StationRow) => places.find((s) => s.slot === st.slot)?.short ?? st.name;
  const press = () => {
    if (main) tune(main);
    else if (next) goTo(next.slot);
  };

  // ---- the keyboard, wherever on the screen it is

  const pressed = useRef(press);
  pressed.current = press;
  useEffect(() => {
    const elsewhere = (e: KeyboardEvent) =>
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      Boolean((e.target as Element).closest?.('input, textarea, select')) ||
      document.querySelector('[role="dialog"], dialog[open]') !== null;
    const onDown = (e: KeyboardEvent) => {
      if (elsewhere(e)) return;
      if (ARROWS.includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) trip.press(e.key, performance.now());
        wake.current();
      } else if (e.key === 'Escape') {
        // Up first. From up there, the page's own rule for Escape leaves the screen.
        if (!trip.rise(performance.now())) return;
        e.preventDefault();
        wake.current();
      } else if (e.key === 'Enter' && !(e.target as Element).closest?.('a, button')) {
        e.preventDefault();
        if (!e.repeat) pressed.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      trip.release(e.key, performance.now());
      wake.current();
    };
    // On the way down, before the page's own Escape.
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [trip]);

  // ---- the finger

  const at = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top] as const;
  };
  const letGo = (e: React.PointerEvent, tapped: boolean) => {
    const tap = trip.letGo(e.pointerId, performance.now());
    wake.current();
    // A tap on a face: go there, across the whole country too.
    if (tap && tapped && pressedFace.current) goTo(pressedFace.current.place.slot);
  };
  /** The face nearest to a finger, as far as a fingertip reaches. */
  const faceAt = (x: number, y: number) => {
    const off = (s: Shown) => Math.hypot(s.x - x, s.y - y);
    return shown.current
      .filter((s) => off(s) < Math.max(24, s.size / 2 + 6))
      .reduce<Shown | null>((a, b) => (a && off(a) <= off(b) ? a : b), null);
  };

  const song = main ? songBox(main) : null;
  const programme = song?.kind === 'programme';
  const shownOne = main ?? next;

  return (
    <div className="road">
      <div className="road-stage" ref={stage} data-roads={land ? 'here' : roads}>
        {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: it takes the arrow keys itself */}
        <canvas
          ref={canvas}
          className="road-map"
          tabIndex={0}
          role="application"
          aria-label="Road map of the lower 48 with someone on a bike. The arrow keys ride, Enter tunes, Escape goes back up."
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            // As it stands now: the country has dived away under the finger by the time it lifts.
            const face = faceAt(...at(e));
            if (trip.touch(e.pointerId, ...at(e), performance.now())) pressedFace.current = face;
            wake.current();
          }}
          onPointerMove={(e) => {
            trip.move(e.pointerId, ...at(e));
            wake.current();
          }}
          onPointerUp={(e) => letGo(e, true)}
          onPointerCancel={(e) => letGo(e, false)}
        />
        {land || roads === 'coming' ? null : (
          <div className="road-note" aria-live="polite">
            <span>
              {roads === 'late' ? 'The roads are on their way.' : 'The roads did not come.'}
            </span>
            {roads === 'lost' ? (
              <Key depth="low" flush onClick={fetchRoads}>
                Try again
              </Key>
            ) : null}
          </div>
        )}
      </div>

      <div className="road-card">
        <Well className="road-song">
          {song ? (
            <>
              <Readout tone={programme ? 'cream' : 'green'}>{song.main}</Readout>
              <Readout tone={programme ? 'sand' : 'teal'}>{song.sub}</Readout>
            </>
          ) : (
            <Readout tone="sand">Nobody in reach here</Readout>
          )}
        </Well>
        <div className="road-keys">
          <Key
            className="road-tune"
            station={main ? main.look : undefined}
            latched={main ? sounds(main) : undefined}
            aria-disabled={main && !main.canPlay && !main.playing && !busy ? true : undefined}
            onClick={press}
          >
            <span className="road-face" aria-hidden="true">
              {shownOne ? <StationFace station={shownOne} singing={Boolean(main)} still /> : null}
            </span>
            <span className="road-words">
              <span className="road-name">
                {main
                  ? sounds(main)
                    ? shortOf(main)
                    : `Tune ${shortOf(main)}`
                  : next
                    ? `Ride to ${shortOf(next)}`
                    : ''}
              </span>
              <span className="road-where">
                <span className="road-city">{shownOne ? `${shownOne.city}, ` : ''}</span>
                <span ref={far} />
              </span>
            </span>
          </Key>
          {others.map((st) => (
            <Key
              key={st.slot}
              className="road-other"
              station={st.look}
              stack
              latched={sounds(st)}
              aria-label={`Tune ${st.name}, ${st.city}`}
              aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
              onClick={() => tune(st)}
            >
              <span className="road-face" aria-hidden="true">
                <StationFace station={st} singing={false} still />
              </span>
              <span className="road-short" aria-hidden="true">
                {shortOf(st)}
              </span>
            </Key>
          ))}
        </div>
      </div>

      {/* Read out when somebody comes into reach, or the last one is gone. */}
      <p className="visually-hidden" aria-live="polite">
        {main
          ? `In reach: ${[main, ...others].map((st) => `${st.name}, ${st.city}`).join('; ')}.`
          : 'Nobody in reach.'}
      </p>
      <ul className="visually-hidden" aria-label="Every station on the map">
        {places.map((s) => (
          <li key={s.slot}>
            {s.name}, {s.city}
          </li>
        ))}
      </ul>

      {posing ? (
        <div hidden ref={posed}>
          {stations.flatMap((st) =>
            (['rest', 'sing'] as const).map((pose) => (
              <div key={`${st.slot} ${pose}`} data-face={faceKey(st)} data-pose={pose}>
                <StationFace station={st} singing={pose === 'sing'} still />
              </div>
            )),
          )}
        </div>
      ) : null}
    </div>
  );
}
