import { defineBench } from '../../bench/types';
import BottomKeys from './index';

export default defineBench({
  title: 'bottom keys',
  states: [{ name: 'Stub', render: () => <BottomKeys /> }],
});
