import { defineBench } from '../../bench/types';
import Keys from './index';

export default defineBench({
  title: 'keys',
  states: [{ name: 'Stub', render: () => <Keys /> }],
});
