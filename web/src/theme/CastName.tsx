/** Room for "Living Room TV" and its like. */
const MOST = 16;

const cut = (name: string): string =>
  name.length > MOST ? `${name.slice(0, MOST - 1).trimEnd()}\u2026` : name;

/**
 * A line with a TV's name in it, which is whatever its owner typed. A long one is cut to the eye, and
 * a screen reader says it whole. It is cut as text, so that the line wraps as any other does.
 */
export function CastName({
  line: { before, tv, after },
}: {
  line: { before: string; tv: string | null; after: string };
}) {
  if (!tv || cut(tv) === tv) return `${before}${tv ?? ''}${after}`;
  return (
    <>
      <span aria-hidden="true">{`${before}${cut(tv)}${after.replace(/^\./, '')}`}</span>
      <span className="visually-hidden">{`${before}${tv}${after}`}</span>
    </>
  );
}
