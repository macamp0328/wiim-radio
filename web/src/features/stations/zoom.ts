/** With "Bigger keys and text" the screen is zoomed: what a box measures is not what a scroll counts in. */
export const zoomOf = (el: HTMLElement): number =>
  el.getBoundingClientRect().height / el.offsetHeight || 1;
