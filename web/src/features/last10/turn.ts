// The paper of Last 10 turns over (#321): the side that was read turns away to its edge, and the
// other comes in from there (#471). The page has the new side at once, so the focus, the screen
// reader and taps answer at once. What turns away is a picture of the old side, laid over it.
import { moves } from './slip';

/** Each half of the turn, in ms. */
export const HALF_MS = 160;
/** Where one side gives way to the other: all but edge-on, so there is always some paper to see. */
const EDGE = 85;

const lean = (deg: number) => `perspective(900px) rotateY(${deg}deg)`;

interface Turn {
  picture: HTMLElement;
  /** The picture's film and the sheet's. */
  films: Animation[];
}
const turns = new WeakMap<HTMLElement, Turn>();

/** The turn that is on is over: the paper lies flat, as it now reads. */
export function endTurn(sheet: HTMLElement): void {
  const turn = turns.get(sheet);
  if (!turn) return;
  turns.delete(sheet);
  for (const film of turn.films) film.cancel();
  turn.picture.remove();
}

/** The sheet as it lies now, over itself. Nothing on it can be used or read out. */
function pictureOf(sheet: HTMLElement, pane: HTMLElement): HTMLElement {
  const picture = sheet.cloneNode(true) as HTMLElement;
  picture.classList.add('last10-leaf');
  for (const name of ['role', 'aria-modal', 'aria-label', 'tabindex'])
    picture.removeAttribute(name);
  picture.setAttribute('aria-hidden', 'true');
  // Not `inert`: a tap on it must end here, not fall through to what is not seen yet.
  for (const el of picture.querySelectorAll('button, a')) {
    el.setAttribute('tabindex', '-1');
    el.removeAttribute('href');
  }
  picture.addEventListener('mousedown', (event) => event.preventDefault()); // the focus stays
  // (offsetTop and the rest leave a turn's own lean out.)
  Object.assign(picture.style, {
    position: 'absolute',
    boxSizing: 'border-box',
    top: `${sheet.offsetTop}px`,
    left: `${sheet.offsetLeft}px`,
    width: `${sheet.offsetWidth}px`,
    height: `${sheet.offsetHeight}px`,
    maxHeight: 'none',
    margin: '0',
  });
  pane.append(picture);
  const body = picture.querySelector('.sheet-body');
  if (body) body.scrollTop = sheet.querySelector('.sheet-body')?.scrollTop ?? 0;
  return picture;
}

/**
 * Turns the paper. Call it while the old side is still drawn. `way`: 1 to the story, -1 back to the
 * songs. Turned again in the middle, it goes back from where it is: the two halves mirror each other.
 */
export function turnOver(sheet: HTMLElement, way: 1 | -1): void {
  const pane = sheet.parentElement;
  const done = turns.get(sheet)?.films[0]?.currentTime;
  endTurn(sheet);
  // No film under "reduce motion", nor while the paper is still on its way from its key.
  if (!pane || !moves() || pane.dataset.moving !== undefined) return;
  const picture = pictureOf(sheet, pane);
  const timing: KeyframeAnimationOptions = { duration: 2 * HALF_MS, fill: 'both' };
  const films = [
    picture.animate(
      [
        { offset: 0, transform: lean(0), visibility: 'visible', easing: 'ease-in' },
        { offset: 0.5, transform: lean(way * EDGE), visibility: 'visible' },
        { offset: 0.5, transform: lean(way * EDGE), visibility: 'hidden' },
        { offset: 1, transform: lean(way * EDGE), visibility: 'hidden' },
      ],
      timing,
    ),
    sheet.animate(
      [
        { offset: 0, transform: lean(0), opacity: 0 },
        { offset: 0.5, transform: lean(0), opacity: 0 },
        { offset: 0.5, transform: lean(-way * EDGE), opacity: 1, easing: 'ease-out' },
        { offset: 1, transform: lean(0), opacity: 1 },
      ],
      timing,
    ),
  ];
  if (typeof done === 'number')
    for (const film of films) film.currentTime = Math.max(0, 2 * HALF_MS - done);
  turns.set(sheet, { picture, films });
  films[1]?.finished.then(
    () => turns.get(sheet)?.films === films && endTurn(sheet),
    () => {}, // cancelled: another turn, or the sheet is closing
  );
}
