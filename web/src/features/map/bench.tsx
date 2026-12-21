import { defineBench } from '../../bench/types';
import MapScreen from './index';

export default defineBench({
  title: 'map',
  states: [{ name: 'Stub', render: () => <MapScreen /> }],
});
