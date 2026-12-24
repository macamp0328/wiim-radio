import { useEffect, useRef } from 'react';
import { defineBench } from '../../bench/types';
import { mount } from './board';

/** Takes to press and compare, for Miles to choose from (#190). Nothing here is on the deck. */
function Board() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => mount(root.current as HTMLDivElement), []);
  return <div ref={root} />;
}

export default defineBench({
  title: 'button sounds',
  states: [{ name: 'Press to compare', render: () => <Board /> }],
});
