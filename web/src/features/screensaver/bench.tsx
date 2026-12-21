import { defineBench } from '../../bench/types';
import Screensaver from './index';

export default defineBench({
  title: 'screensaver',
  states: [{ name: 'Stub', render: () => <Screensaver /> }],
});
