import { defineBench } from '../../bench/types';
import Light from './index';

export default defineBench({
  title: 'light',
  states: [{ name: 'Stub', render: () => <Light /> }],
});
