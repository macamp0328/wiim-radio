// The layer the figures are on, and all their code: loaded only when they are shown (index.tsx).
import { useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from '../../theme';
import './figures.css';
import { stage } from './engine';

export default function Stage() {
  const still = useReducedMotion();
  const layer = useRef<HTMLDivElement>(null);
  // Gone before the dial counts the keys (keys/dial.ts): its layer in the tray lies among them.
  useLayoutEffect(() => (layer.current ? stage(layer.current, { still }) : undefined), [still]);
  return <div className="figures" ref={layer} aria-hidden="true" />;
}
