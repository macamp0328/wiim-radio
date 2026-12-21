/** A labelled box that stands in for a piece nobody has built yet. A feature replaces it. */
export function Stub({ name, issue }: { name: string; issue: string }) {
  return (
    <div className="stub" data-stub={name}>
      <strong>{name}</strong>
      <span>stub, built by {issue}</span>
    </div>
  );
}
