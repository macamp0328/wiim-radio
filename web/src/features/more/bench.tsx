import { defineBench } from '../../bench/types';
import More from './index';

export default defineBench({
  title: 'more',
  states: [{ name: 'Stub', render: () => <More /> }],
});
