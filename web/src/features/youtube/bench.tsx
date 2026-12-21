import { defineBench } from '../../bench/types';
import YouTube from './index';

export default defineBench({
  title: 'youtube',
  states: [{ name: 'Stub', render: () => <YouTube /> }],
});
