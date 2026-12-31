// A time or a curve that a script waits for, or runs beside, is written twice: in the script and in
// the style. These hold the two together (#473). Most are tokens (tokens.css).
import { describe, expect, it } from 'vitest';
import { WAKE_MS } from '../features/auth/useLock';
import { DUCK_MS } from '../features/figures/actor';
import { LONG_PRESS_MS } from '../features/keys/StationKey';
import { HOLD } from '../features/last10/film';
import { SLIDE_MS } from '../features/last10/useSlideDown';
import { OUT_MS as LIGHT_OUT_MS } from '../features/light';
import { SINK_MS } from '../features/player';
import { GO_MS, RISE_MS, SET_MS } from '../features/screensaver/Sleeve';
import { SUN_MS } from '../features/screensaver/Sun';
import { SORT_MS } from '../features/stations/useSorted';
import { TURN_MS } from '../features/strip/cover';
import { LATE_S, OFF_MS, STUCK_MS } from '../features/strip/Tape';
import { FAIL_MS, LOCK_MS, TUNE_MIN_MS } from '../features/tuning/machine';
import { NEEDLE_S, RUN_CURVE } from '../features/tuning/TuningSweep';
import { STROKE_MS } from '../features/welcome/act';
import { AFTER_MS } from '../features/welcome/index';
import { RISE_MS as LETTER_MS, OUT_MS as LETTER_OUT_MS } from '../features/welcome/Letter';
import { GROW_MS } from '../shell/fold';
import { OUT_MS as TOAST_OUT_MS } from '../shell/ToastHost';
import { readCss } from './readCss';

const css = readCss();
const of = (path: string) => css[path] ?? '';
const tokens = of('theme/tokens.css');

/** What a token says, as written. */
const token = (name: string) => tokens.match(new RegExp(`${name}: ([^;]+);`))?.[1] ?? '';
/** A token that is a time, in ms. */
const ms = (name: string) => Math.round(Number(token(name).match(/^([\d.]+)s$/)?.[1]) * 1000);

describe('a time the script waits for is the time its style takes (#473)', () => {
  it.each([
    ['--dur-sink', SINK_MS, 'features/player/player.css', 'player-sink var(--dur-sink)'],
    ['--dur-box-turn', TURN_MS, 'features/strip/cover.css', 'box-turn var(--dur-box-turn)'],
    ['--dur-tape-off', OFF_MS, 'features/strip/cover.css', 'tape-off var(--dur-tape-off)'],
    ['--dur-wake', WAKE_MS, 'features/auth/auth.css', '--sleep var(--dur-wake)'],
    [
      '--dur-needle',
      NEEDLE_S * 1000,
      'features/tuning/tuning.css',
      'tune-needle var(--dur-needle)',
    ],
    ['--dur-lock', LOCK_MS, 'features/tuning/tuning.css', 'tune-gone var(--dur-lock)'],
    ['--dur-fail', FAIL_MS, 'features/tuning/tuning.css', 'var(--dur-fail)'],
    ['--dur-out', LIGHT_OUT_MS, 'features/light/light.css', 'var(--dur-out)'],
    // The lines make room in the time one takes to arrive.
    ['--dur-row', SLIDE_MS, 'features/last10/last10.css', 'rowIn var(--dur-row)'],
    // The wall is sorted in the time a story takes to come out.
    ['--dur-open', SORT_MS, 'features/stations/stations.css', 'grid-template-rows var(--dur-open)'],
    // A screen that is asked for again while it folds grows from there by script.
    ['--dur-grow', GROW_MS, 'theme/parts.css', 'grow var(--dur-grow)'],
    ['--dur-toast-out', TOAST_OUT_MS, 'theme/parts.css', 'toastOut var(--dur-toast-out)'],
    ['--dur-duck', DUCK_MS, 'features/figures/figures.css', 'visibility 0s var(--dur-duck)'],
    [
      '--dur-cover-go',
      GO_MS,
      'features/screensaver/screensaver.css',
      'saver-set var(--dur-cover-go)',
    ],
    ['--dur-sun', SUN_MS, 'features/screensaver/screensaver.css', 'opacity var(--dur-sun)'],
    ['--dur-letter', LETTER_MS, 'features/welcome/welcome.css', 'transform var(--dur-letter)'],
    [
      '--dur-letter-out',
      LETTER_OUT_MS,
      'features/welcome/welcome.css',
      'transform var(--dur-letter-out)',
    ],
    ['--dur-stroke', STROKE_MS, 'features/welcome/welcome.css', 'clip-path var(--dur-stroke)'],
  ])('%s', (name, script, path, use) => {
    expect(ms(name)).toBe(script);
    expect(of(path)).toContain(use);
  });

  it('leaves the deck to a new listener before the welcome letter comes, and lets it go faster than it came', () => {
    expect(ms('--dur-letter-after')).toBe(AFTER_MS);
    expect(ms('--dur-letter-out') * 2).toBeLessThan(ms('--dur-letter'));
    expect(of('features/welcome/welcome.css')).toContain('transform var(--dur-letter-back)');
  });

  it('counts a strip of tape as on when it is half way', () => {
    expect(of('features/strip/cover.css')).toContain('tape-on var(--dur-tape-on)');
    expect(STUCK_MS * 2).toBe(ms('--dur-tape-on'));
    expect(of('features/strip/cover.css')).toContain(`var(--late, ${LATE_S}s)`);
  });

  it('has the needle down, and the map routes drawn, by the shortest tuning', () => {
    expect(NEEDLE_S * 1000).toBeLessThanOrEqual(TUNE_MIN_MS);
    expect(of('features/map/map.css')).toContain('map-draw var(--dur-draw)');
    expect(of('features/screensaver/screensaver.css')).toContain('saver-draw var(--dur-draw)');
    expect(ms('--dur-draw')).toBeLessThanOrEqual(TUNE_MIN_MS);
  });

  it('has a cover up, lying still, when the script has it so', () => {
    const saver = of('features/screensaver/screensaver.css');
    expect(saver).toContain('saver-rise var(--dur-cover-up) linear var(--dur-cover-after)');
    expect(ms('--dur-cover-after') + ms('--dur-cover-up')).toBe(RISE_MS);
  });

  it('keeps a cover going down until it is back in the sky and every face with it', () => {
    const saver = of('features/screensaver/screensaver.css');
    expect(ms('--dur-cover-go')).toBeLessThanOrEqual(SET_MS);
    // The last face, in the west, starts latest and takes longest to grow back.
    const [, first, across] =
      saver.match(/--saver-late: calc\(([\d.]+)s \+ ([\d.]+)s \* var\(--saver-west/) ?? [];
    const grows = saver.match(/scale ([\d.]+)s cubic-bezier\([^)]*\) var\(--saver-late\)/)?.[1];
    const back = Math.round((Number(first) + Number(across) + Number(grows)) * 1000);
    expect(back).toBeLessThanOrEqual(SET_MS);
  });

  it('is out of a failed tuning when both of its ways out are over', () => {
    const [, lasts, after] =
      of('features/tuning/tuning.css').match(/tune-out ([\d.]+)s linear ([\d.]+)s/) ?? [];
    expect(Math.round((Number(lasts) + Number(after)) * 1000)).toBe(FAIL_MS);
  });

  it('runs the needle on the curve the pips are timed by', () => {
    // Written out in the keyframe itself: Chrome reads no var() for a curve in there.
    expect(of('features/tuning/tuning.css')).toContain(
      `animation-timing-function: cubic-bezier(${RUN_CURVE.join(', ')});`,
    );
  });

  it('slides the list on the curve its lines arrive by', () => {
    expect(token('--ease-out')).toBe('ease-out'); // what useSlideDown.ts says
  });

  it('has the slip out as far as it goes when the hold is done', () => {
    expect(HOLD).toBe(LONG_PRESS_MS);
  });
});
