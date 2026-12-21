import { defineBench } from '../../bench/types';
import Last10 from './index';

export default defineBench({
  title: 'last 10',
  states: [
    { name: 'The playing station', render: () => <Last10 /> },
    { name: 'One station (slot 7)', render: () => <Last10 slot="7" /> },
  ],
});
