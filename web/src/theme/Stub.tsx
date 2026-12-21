/**
 * A labelled box that stands in for a piece nobody has built yet. A feature replaces it.
 * `compact` is a one-line chip, for a slot that is small (the header's More key and switch).
 */
export function Stub({ name, issue, compact }: { name: string; issue: string; compact?: boolean }) {
  return (
    <div className="stub" data-stub={name} data-compact={compact ? 'true' : undefined}>
      <strong>{name}</strong>
      <span>stub, built by {issue}</span>
    </div>
  );
}
