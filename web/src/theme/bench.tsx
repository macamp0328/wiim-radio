import { defineBench } from '../bench/types';
import { Stub } from './Stub';

export default defineBench({
  title: 'Theme: stub box',
  states: [{ name: 'Default', render: () => <Stub name="example" issue="#0" /> }],
});
