// The recorded takes, as data addresses. Only ever imported when the page has loaded (index.ts), so
// that they are a chunk of their own. Where each is from: takes/README.md.
import key1 from './takes/key-1.mp3?inline';
import key2 from './takes/key-2.mp3?inline';
import key3 from './takes/key-3.mp3?inline';
import stop1 from './takes/stop-1.mp3?inline';
import stop2 from './takes/stop-2.mp3?inline';
import stop3 from './takes/stop-3.mp3?inline';
import stop4 from './takes/stop-4.mp3?inline';

export const TAKES = { stop: [stop1, stop2, stop3, stop4], key: [key1, key2, key3] };
