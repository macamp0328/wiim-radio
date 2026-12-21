import { defineBench } from '../../bench/types';
import Tuning from './index';

export default defineBench({
  title: 'tuning',
  states: [{ name: 'Stub', render: () => <Tuning /> }],
});
