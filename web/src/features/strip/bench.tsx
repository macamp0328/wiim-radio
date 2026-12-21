import { defineBench } from '../../bench/types';
import Strip from './index';

export default defineBench({
  title: 'strip',
  states: [{ name: 'Stub', render: () => <Strip /> }],
});
