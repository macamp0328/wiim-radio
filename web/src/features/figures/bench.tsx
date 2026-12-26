import { defineBench } from '../../bench/types';
import { frame, type Pose } from './draw';
import { FiguresRow } from './FiguresRow';
import './figures.css';

const POSES: Pose[] = [
  'stand',
  'walk1',
  'walk2',
  'crouch',
  'up',
  'point',
  'wave',
  'sit',
  'nap',
  'dance1',
  'dance2',
  'hang',
  'star',
  'stretch',
  'drum1',
  'drum2',
  'awe',
  'plonk',
];

/** Every pose at twice its size. The stage itself needs a whole deck: open the page to see it. */
const poses = () => (
  <div
    style={{ display: 'flex', flexWrap: 'wrap', gap: 40, padding: 32, background: 'var(--tray)' }}
  >
    {POSES.map((pose, i) => (
      <div
        key={pose}
        ref={(el) => {
          if (!el) return;
          el.innerHTML = `<svg width="30" height="40" viewBox="0 0 30 40">${frame(pose, { phones: i % 6 === 0, tuft: i })}</svg>`;
        }}
        className="fig-body"
        style={{ position: 'static', scale: '2', margin: '12px 8px' }}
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
