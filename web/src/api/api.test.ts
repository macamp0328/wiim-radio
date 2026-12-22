// The mode tests live in react.test.tsx beside the code that reads the mode.
import { describe, expect, it } from 'vitest';
import * as api from './index';

describe('the public surface of web/src/api', () => {
  it('exports what the features are told to use', () => {
    for (const name of [
      'useOnAir',
      'useServerClock',
      'OnAirSample',
      'OnAirProvider',
      'createSampleStore',
      'createClient',
      'songKey',
      'songWords',
      'SONG_FILLER',
      'safeHref',
      'songProgress',
      'clock',
      'formatWhen',
      'sampleListeners',
      'SAMPLE_SET_NAMES',
      'SAMPLE_PLACE',
    ] as const) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('names the sample sets', () => {
    expect([...api.SAMPLE_SET_NAMES]).toEqual([
      'house',
      'phone',
      'stopped',
      'switching',
      'stale',
      'down',
      'mini-off',
      'no-speakers',
      'needs-look',
      'no-youtube',
      'padded',
      'hosted',
      'locked',
      'no-place',
    ]);
  });
});
