// The layer the figures are on, and all their code: loaded only when they are shown (index.tsx).
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../../theme';
import './figures.css';
import { stage } from './engine';

export default function Stage({ askAfterMs }: { askAfterMs?: number }) {
  const still = useReducedMotion();
  const layer = useRef<HTMLDivElement>(null);
  useEffect(
    () => (layer.current ? stage(layer.current, { still, askAfterMs }) : undefined),
    [still, askAfterMs],
  );
  return <div className="figures" ref={layer} aria-hidden="true" />;
}
