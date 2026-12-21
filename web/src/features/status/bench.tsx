import { defineBench } from '../../bench/types';
import Status from './index';

export default defineBench({
  title: 'status',
  states: [{ name: 'Stub', render: () => <Status /> }],
});
