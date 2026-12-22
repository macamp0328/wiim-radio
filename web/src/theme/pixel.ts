/**
 * Keeps `--dpr` on `<html>`: how many device pixels there are to one CSS px. tokens.css rounds
 * every line width and key depth with it, so an outline is the same number of device pixels all
 * the way round (a border is rounded by the browser, a shadow is not).
 *
 * It changes when the window moves to another display or the page is zoomed, so it is watched. A
 * media query for one exact ratio is the only event there is for it, and it has to be asked again
 * for the new ratio each time. Returns a function that stops watching.
 */
export function watchPixelRatio(root: HTMLElement = document.documentElement): () => void {
  let query: MediaQueryList | null = null;
  const update = () => {
    query?.removeEventListener('change', update);
    const ratio = window.devicePixelRatio || 1;
    root.style.setProperty('--dpr', String(ratio));
    query = window.matchMedia?.(`(resolution: ${ratio}dppx)`) ?? null;
    query?.addEventListener('change', update);
  };
  update();
  return () => query?.removeEventListener('change', update);
}
