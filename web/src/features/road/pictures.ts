// The stations' faces as pictures a canvas can draw at any size. They are the screensaver's own faces
// (faces/StationFace), hats and all, taken from the page once they are on it (Road.tsx draws them unseen).
import css from '../screensaver/faces/faces.css?inline';

/** Room round a head of 100 units, for ears, hats and whatever else sticks out. */
const ROOM = 24;
const SIDE = 296;
/** The picture is this much larger than the head in it. */
export const PICTURE = (100 + 2 * ROOM) / 100;

const shape = (svg: Element, wide: number, high: number): string => {
  const copy = svg.cloneNode(true) as Element;
  copy.setAttribute('width', String(wide));
  copy.setAttribute('height', String(high));
  copy.setAttribute('overflow', 'visible');
  return new XMLSerializer().serializeToString(copy);
};

/** One drawn face (`.saver-face`) as the text of one picture. */
export function faceSvg(face: HTMLElement, ink: string): string {
  const head = face.querySelector('.face-body > svg');
  if (!head) return '';
  const hat = face.querySelector<HTMLElement>('.santa-hat');
  const cap = hat?.querySelector('svg');
  let worn = '';
  if (hat && cap) {
    const [x, y, wide] = [hat.style.left, hat.style.top, hat.style.width].map(Number.parseFloat);
    const lean = Number.parseFloat(hat.style.rotate) || 0;
    // As SantaHat.css places it: by the middle of its brim, 20 by 27 in a drawing 40 by 32.
    worn = `<g transform="translate(${x} ${y}) rotate(${lean}) scale(${(wide ?? 0) / 40}) translate(-20 -27)">${shape(cap, 40, 32)}</g>`;
  }
  // The faces' own rules, less their motion: a picture holds still.
  const look = `svg{--ink:${ink};--face-line:7px}${css}*{animation:none!important}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="${-ROOM} ${-ROOM} ${100 + 2 * ROOM} ${100 + 2 * ROOM}"><style>${look.replace(/[<&]/g, '')}</style>${shape(head, 100, 100)}${worn}</svg>`;
}

/** Drawn once and kept: scaling a small picture costs a phone nothing. */
export function draw(svg: string): Promise<HTMLCanvasElement | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = SIDE;
      c.height = SIDE;
      c.getContext('2d')?.drawImage(img, 0, 0, SIDE, SIDE);
      done(c);
    };
    img.onerror = () => done(null);
    img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  });
}

export interface Pictures {
  rest?: HTMLCanvasElement;
  sing?: HTMLCanvasElement;
}
/** By station and look (`faceKey`), for as long as the page is open. */
export const pictures = new Map<string, Pictures>();
