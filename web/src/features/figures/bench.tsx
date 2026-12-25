import { defineBench } from '../../bench/types';
import { figure, type Pose } from './draw';
import { FiguresRow } from './FiguresRow';
import './figures.css';

const POSES: Pose[] = ['stand', 'walk1', 'walk2', 'crouch', 'up', 'point', 'wave', 'sit'];

/** Every pose at twice its size. The stage itself needs a whole deck: open the page to see it. */
const poses = () => (
  <div
    style={{ display: 'flex', flexWrap: 'wrap', gap: 24, padding: 24, background: 'var(--tray)' }}
  >
    {POSES.map((pose) => (
      <div
        key={pose}
        ref={(el) => {
          if (!el) return;
          el.innerHTML = figure();
          el.querySelector<SVGElement>(`g[data-pose="${pose}"]`)?.style.setProperty('opacity', '1');
        }}
        className="fig-body"
        style={{ position: 'static', scale: '2', margin: '20px 8px' }}
      />
    ))}
  </div>
);

export default defineBench({
  title: 'figures',
  states: [
    { name: 'Poses', render: poses },
    { name: 'The switch in More', sample: 'house', render: () => <FiguresRow /> },
  ],
});
