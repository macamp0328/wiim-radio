// The creatures themselves (#277, npc.html): the stick figure Miles picked with a bigger head, bigger
// eyes and a sprig of hair that differs from one to the next, in a box 30 by 40, feet at 38. Every
// line is drawn twice, a cream edge under the ink, so that it reads on any station's colour. No
// colour of its own (#228).

const HEAD = 'M15 0a8.5 8.5 0 1 0 .01 0Z';
const PHONES = 'M6.2 9C5 -4 25 -4 23.8 9';
const TUFTS = [
  'M15 0q0-5 5-5',
  'M12 1l-3-5M18 1l3-5',
  'M15 0V-6M15 0l-5-4M15 0l5-4',
  'M11 1q-2-7 6-6q4 2 0 4',
];

// [head dx, head dy, the body and the limbs]
const POSES = {
  stand: [0, 0, 'M15 15V27M15 18L8 25M15 18L22 25M15 27L10 38M15 27L20 38'],
  walk1: [0, 0, 'M15 15V27M15 18L9 24M15 18L21 23M15 27L8 37M15 27L19 33L22 38'],
  walk2: [0, 0, 'M15 15V27M15 18L12 26M15 18L19 26M15 27L14 38M15 27L19 32L16 37'],
  up: [0, 0, 'M15 15V27M15 18L6 9M15 18L24 9M15 27L8 32L11 38M15 27L22 32L19 38'],
  crouch: [0, 2, 'M15 17V29M15 20L5 23M15 20L25 23M15 29L7 31L10 38M15 29L23 31L20 38'],
  point: [0, 2, 'M15 17V29M15 20L7 17L6 9M15 20L25 26L26 37M15 29L7 32L7 38M15 29L21 32L20 38'],
  wave: [0, 0, 'M15 15V27M15 18L8 25M15 18L23 15L25 6M15 27L10 38M15 27L20 38'],
  sit: [0, 3, 'M15 18V30M15 21L8 28M15 21L22 28M15 30L9 31L9 42M15 30L21 31L21 41'],
  nap: [4, 7, 'M16 22L14 31M16 24L10 31M16 24L20 32L24 35M14 31L6 33L5 38M14 31L23 33L26 38'],
  dance1: [-2, 0, 'M14 15L16 27M14 18L5 14L6 6M14 18L23 22L27 16M16 27L9 38M16 27L24 32L22 38'],
  dance2: [2, 0, 'M16 15L14 27M16 18L7 22L3 16M16 18L25 14L24 6M14 27L6 32L8 38M14 27L21 38'],
  hang: [0, 1, 'M15 16V28M15 18L9 1M15 18L21 1M15 28L12 38M15 28L19 37'],
  star: [0, 0, 'M15 15V27M15 18L2 10M15 18L28 10M15 27L4 38M15 27L26 38'],
  stretch: [0, -2, 'M15 13V26M15 16L8 8L11 0M15 16L22 8L19 0M15 26L12 38M15 26L18 38'],
  drum1: [
    0,
    3,
    'M15 18L15 30M15 21L5 24L5 32M15 21L24 23L27 30M15 30L8 32L10 38M15 30L22 32L20 38',
  ],
  drum2: [
    0,
    3,
    'M15 18L15 30M15 21L6 23L3 30M15 21L25 24L25 32M15 30L8 32L10 38M15 30L22 32L20 38',
  ],
  awe: [0, -1, 'M15 14V27M15 18L10 25L12 27M15 18L20 25L18 27M15 27L12 38M15 27L18 38'],
  plonk: [0, 6, 'M15 21V33M15 23L5 16M15 23L25 16M15 33L4 34L2 29M15 33L26 34L28 29'],
} as const;

export type Pose = keyof typeof POSES;

export interface Look {
  /** The one with headphones, who has no sprig. */
  phones?: boolean;
  tuft?: number;
}

const eye = (cx: number, cy: number, r: number) =>
  `<circle class="fig-eye" cx="${cx}" cy="${cy}" r="${r}"/>`;

/** One pose, as SVG. Drawn when first struck: most of them never strike all of these. */
export function frame(name: Pose, { phones = false, tuft = 0 }: Look): string {
  const [dx, dy, d] = POSES[name];
  const at = `transform="translate(${dx} ${dy})"`;
  const face =
    name === 'nap'
      ? `<path class="fig-lid" d="M10 9h3.6M16.6 9h3.6" ${at}/>`
      : name === 'awe' || name === 'plonk'
        ? `<g ${at}><g class="fig-eyes">${eye(11.8, 7.4, 2.4)}${eye(18.6, 7.4, 2.4)}</g><circle class="fig-mouth" cx="15.2" cy="13" r="1.7"/></g>`
        : `<g ${at}><g class="fig-eyes">${eye(12, 8, 1.7)}${eye(18.4, 8, 1.7)}</g></g>`;
  const sprig = TUFTS[tuft % TUFTS.length];
  const hair = phones
    ? ''
    : `<path class="fig-edge" d="${sprig}" ${at}/><path class="fig-hair" d="${sprig}" ${at}/>`;
  const cans = phones
    ? `<path class="fig-edge" d="${PHONES}" ${at}/><path class="fig-band" d="${PHONES}" ${at}/><g ${at}><ellipse class="fig-cup" cx="6.2" cy="10" rx="2.5" ry="3.8"/><ellipse class="fig-cup" cx="23.8" cy="10" rx="2.5" ry="3.8"/></g>`
    : '';
  return `<g data-pose="${name}"><path class="fig-edge" d="${d}"/><path class="fig-edge" d="${HEAD}" ${at}/><path class="fig-ink" d="${d}"/><path class="fig-ink fig-head" d="${HEAD}" ${at}/>${hair}${face}${cans}</g>`;
}
