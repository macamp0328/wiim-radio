import { defineBench } from '../../bench/types';
import { Key } from '../Key';
import { loadSounds, playSound, type SoundName, useSoundLoading } from './index';

/** The deck's three sounds, to press by themselves (#190). Press again for another take. */
function Sounds() {
  useSoundLoading();
  const keys: [SoundName, string][] = [
    ['stop', 'Stop key'],
    ['air', 'ON AIR sign'],
    ['key', 'Station key'],
  ];
  return (
    <div style={{ display: 'grid', gap: 12, padding: 12 }}>
      {keys.map(([name, words]) => (
        <Key key={name} onClick={() => void loadSounds().then(() => playSound(name))}>
          {words}
        </Key>
      ))}
    </div>
  );
}

export default defineBench({
  title: 'button sounds',
  states: [{ name: 'The three sounds', render: () => <Sounds /> }],
});
