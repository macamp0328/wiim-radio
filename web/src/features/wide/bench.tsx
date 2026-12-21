import { defineBench } from '../../bench/types';
import Wide from './index';

export default defineBench({
  title: 'wide',
  states: [{ name: 'Stub', render: () => <Wide /> }],
});
