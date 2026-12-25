// The figure itself: a few poses in a box 30 by 40, feet at 38. Every line is drawn twice, a cream
// edge under the ink, so that it reads on any station's colour. No colour of its own (#228).

export type Pose = 'stand' | 'walk1' | 'walk2' | 'up' | 'crouch' | 'point' | 'wave' | 'sit';

const HEAD = 'M15 3a6 6 0 1 0 .01 0Z';

const POSES: Record<Pose, string> = {
  stand: 'M15 15V27M15 18L8 25M15 18L22 25M15 27L10 38M15 27L20 38',
  walk1: 'M15 15V27M15 18L9 24M15 18L21 23M15 27L8 37M15 27L19 33L22 38',
  walk2: 'M15 15V27M15 18L12 26M15 18L19 26M15 27L14 38M15 27L19 32L16 37',
  up: 'M15 15V27M15 18L6 9M15 18L24 9M15 27L8 32L11 38M15 27L22 32L19 38',
  crouch: 'M15 17V29M15 20L5 23M15 20L25 23M15 29L7 31L10 38M15 29L23 31L20 38',
  point: 'M15 17V29M15 20L7 17L6 9M15 20L25 26L26 37M15 29L7 32L7 38M15 29L21 32L20 38',
  wave: 'M15 15V27M15 18L8 25M15 18L23 15L25 6M15 27L10 38M15 27L20 38',
  sit: 'M15 18V30M15 21L8 28M15 21L22 28M15 30L9 31L9 42M15 30L21 31L21 41',
};

/** How far the head comes down with the body in a pose. */
const DUCK: Partial<Record<Pose, number>> = { crouch: 2, point: 2, sit: 3 };

export function figure(): string {
  const groups = (Object.keys(POSES) as Pose[]).map((name) => {
    const d = POSES[name];
    const dy = DUCK[name] ?? 0;
    const head = `d="${HEAD}" transform="translate(0 ${dy})"`;
    return `<g data-pose="${name}"><path class="fig-edge" d="${d}"/><path class="fig-edge" ${head}/><path class="fig-ink" d="${d}"/><path class="fig-ink fig-head" ${head}/><path class="fig-eyes" d="M13 ${8.5 + dy}h.01M17.4 ${8.5 + dy}h.01"/></g>`;
  });
  return `<svg width="30" height="40" viewBox="0 0 30 40">${groups.join('')}</svg>`;
}
