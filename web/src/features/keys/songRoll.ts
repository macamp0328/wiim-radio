// A song too long for its box, on the station at the needle: its lines roll up one at a time, each
// held long enough to read, until the last, and then from the top again (#346).

/** How long each stand is held, in ms, and how long one line takes to roll. */
const HOLD_MS = 2400;
const ROLL_MS = 360;

/** Start it on this key, if its title does not fit. Gives back how to stop it. */
export function rollSong(cell: Element): () => void {
  const line = cell.querySelector<HTMLElement>('.stkey-main');
  const text = line?.querySelector<HTMLElement>('.stkey-text');
  if (!line || !text || typeof text.animate !== 'function') return () => undefined;
  const tall = Number.parseFloat(getComputedStyle(line).fontSize);
  const shown = Math.round(line.clientHeight / tall);
  // Whole, without the dots at its end.
  line.style.height = `${line.offsetHeight}px`;
  line.dataset.rolls = 'true';
  const more = Math.round(text.offsetHeight / tall) - shown;
  const stop = () => {
    delete line.dataset.rolls;
    line.style.height = '';
  };
  if (!(more > 0)) {
    stop();
    return () => undefined;
  }
  const length = (more + 1) * HOLD_MS + (more + 1) * ROLL_MS;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= more; i++) {
    const from = i * (HOLD_MS + ROLL_MS);
    const transform = `translateY(${-i * tall}px)`;
    frames.push({ transform, offset: from / length, easing: 'linear' });
    frames.push({ transform, offset: (from + HOLD_MS) / length, easing: 'ease-in-out' });
  }
  frames.push({ transform: 'translateY(0)', offset: 1 });
  const film = text.animate(frames, { duration: length, iterations: Number.POSITIVE_INFINITY });
  return () => {
    film.cancel();
    stop();
  };
}
