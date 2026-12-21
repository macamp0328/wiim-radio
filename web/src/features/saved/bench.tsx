import { defineBench } from '../../bench/types';
import Saved from './index';

export default defineBench({
  title: 'saved',
  states: [{ name: 'Stub', render: () => <Saved /> }],
});
