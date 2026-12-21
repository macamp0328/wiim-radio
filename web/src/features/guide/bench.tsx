import { defineBench } from '../../bench/types';
import Guide from './index';

export default defineBench({
  title: 'guide',
  states: [{ name: 'Stub', render: () => <Guide /> }],
});
