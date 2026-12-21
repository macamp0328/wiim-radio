import { defineBench } from '../../bench/types';
import Player from './index';

export default defineBench({
  title: 'player',
  states: [{ name: 'Stub', render: () => <Player /> }],
});
