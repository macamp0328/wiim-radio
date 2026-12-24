// Everything on the listening page (#190): each candidate by name, and where each recording is from.

import {
  keyClick,
  keyPiano,
  keySpring,
  micPa,
  micThump,
  micTwice,
  type Recipe,
  stopClunk,
  stopTape,
  stopWindDown,
} from './synth';
import console1 from './takes/console-1.mp3?inline';
import console2 from './takes/console-2.mp3?inline';
import console3 from './takes/console-3.mp3?inline';
import mic1 from './takes/micstand-1.mp3?inline';
import mic2 from './takes/micstand-2.mp3?inline';
import mic3 from './takes/micstand-3.mp3?inline';
import mic4 from './takes/micstand-4.mp3?inline';
import mic5 from './takes/micstand-5.mp3?inline';
import deck1 from './takes/tapedeck-1.mp3?inline';
import deck2 from './takes/tapedeck-2.mp3?inline';
import deck3 from './takes/tapedeck-3.mp3?inline';
import deck4 from './takes/tapedeck-4.mp3?inline';

export interface Credit {
  author: string;
  licence: string;
  page: string;
}

export interface Candidate {
  name: string;
  about: string;
  /** A recording's takes, as data addresses; or a recipe the browser makes its takes from. */
  takes?: string[];
  recipe?: Recipe;
  credit?: Credit;
}

export interface Sound {
  title: string;
  /** What a loaded file of Miles's own is named after: "Stop 5". */
  prefix: string;
  candidates: Candidate[];
  /** Recordings that need a sign-in to download, as macamp0328's comment on #190 lists them. */
  elsewhere: (Credit & { about: string })[];
}

const freesound = (
  user: string,
  id: number,
  licence: string,
  about: string,
): Credit & { about: string } => ({
  author: user,
  licence,
  page: `https://freesound.org/people/${user}/sounds/${id}/`,
  about,
});
const BY = 'CC BY 4.0';

export const SOUNDS: Sound[] = [
  {
    title: 'Stop',
    prefix: 'Stop',
    candidates: [
      {
        name: 'Stop 1',
        about: 'A car stereo’s tape deck. Not a Walkman.',
        takes: [deck1, deck2, deck3, deck4],
        credit: {
          author: 'stephan (PDsounds)',
          licence: 'Public domain',
          page: 'https://commons.wikimedia.org/wiki/File:Car_stereo_tapedeck.ogg',
        },
      },
      { name: 'Stop 2', about: 'A heavy key going down.', recipe: stopClunk },
      { name: 'Stop 3', about: 'The key, then the motor running down.', recipe: stopWindDown },
      { name: 'Stop 4', about: 'Tape whining to a halt, then the key.', recipe: stopTape },
    ],
    elsewhere: [
      freesound('not_yr', 680836, 'CC0', 'play and stop on one cassette player (first choice)'),
      freesound('not_yr', 680832, 'CC0', 'button presses on a cassette player'),
      freesound('Patitodilluvio_', 883393, 'CC0', 'Sony microcassette recorder'),
      freesound('OneKellyOrdered', 624636, 'CC0', 'Casio cassette player'),
      freesound('moxobna', 40164, 'CC0', 'a tape loaded, played and stopped'),
      freesound('djlprojects', 392889, `${BY}, also credit constructabeat`, 'one stop press'),
    ],
  },
  {
    title: 'ON AIR',
    prefix: 'ON AIR',
    candidates: [
      {
        name: 'ON AIR 1',
        about: 'A real microphone knocked as its stand is set up. Not finger taps.',
        takes: [mic1, mic2, mic3, mic4, mic5],
        credit: {
          author: 'ezwa (PDsounds)',
          licence: 'Public domain',
          page: 'https://commons.wikimedia.org/wiki/File:Fixing_mic_stand.ogg',
        },
      },
      { name: 'ON AIR 2', about: 'One thump of a finger.', recipe: micThump },
      { name: 'ON AIR 3', about: 'A thump through a PA, with a little feedback.', recipe: micPa },
      { name: 'ON AIR 4', about: 'Two taps: is this thing on?', recipe: micTwice },
    ],
    elsewhere: [
      freesound('susychristiansen', 149034, 'CC0', 'four finger taps (first choice)'),
      freesound('_Fra_', 445167, 'CC0', 'studio mic taps with feedback'),
      freesound('TRP', 616981, 'CC0', 'tapping check in an empty room'),
      freesound('qubodup', 741035, 'CC0', 'firm taps on a small clip-on mic'),
      freesound('FreqMan', 42929, BY, 'the PA tap before speaking, ringing'),
      freesound('FreqMan', 42930, BY, 'the same, more feedback'),
    ],
  },
  {
    title: 'Station key',
    prefix: 'Key',
    candidates: [
      {
        name: 'Key 1',
        about: 'The power and eject buttons and the supply switch of a games console.',
        takes: [console1, console2, console3],
        credit: {
          author: 'recorded by the uploader, not named (Internet Archive)',
          licence: 'CC0',
          page: 'https://archive.org/details/ps2-sound-effects',
        },
      },
      { name: 'Key 2', about: 'A small, dry plastic click.', recipe: keyClick },
      { name: 'Key 3', about: 'A tape deck’s piano key: thud, then catch.', recipe: keyPiano },
      { name: 'Key 4', about: 'A click with a spring behind it.', recipe: keySpring },
    ],
    elsewhere: [
      ...[277651, 277652, 277664, 277670, 277662].map((id, i) =>
        freesound('Coral_Island_Studios', id, 'CC0', `set A, take ${i + 1}: a simple button`),
      ),
      ...[134712, 134711, 134714, 139061].map((id) =>
        freesound('joedeshon', id, BY, 'set B: a push-button light switch'),
      ),
      freesound('iainmccurdy', 699249, BY, 'set C: 1960s tape recorder keys, many takes'),
      freesound('Jofae', 367852, 'CC0', 'one press and release'),
    ],
  },
];

/** Stations to hear a sound over, at the addresses a page may play (onair/stations.py). */
export const STATIONS = [
  { name: 'KEXP', url: 'https://kexp.streamguys1.com/kexp160.aac' },
  { name: 'WWOZ', url: 'https://wwoz-sc.streamguys1.com/wwoz-hi.mp3' },
  { name: 'The Current', url: 'https://current.stream.publicradio.org/current.aac' },
];
