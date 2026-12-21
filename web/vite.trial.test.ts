import { describe, expect, it } from 'vitest';
import { trialTarget } from './vite.trial.ts';

describe('dev:trial target', () => {
  it('accepts a trial dashboard on this computer', () => {
    expect(trialTarget({ ONAIR_TRIAL_URL: 'http://127.0.0.1:52341' })).toBe(
      'http://127.0.0.1:52341',
    );
    expect(trialTarget({ ONAIR_TRIAL_URL: 'http://localhost:8123/' })).toBe(
      'http://localhost:8123',
    );
  });

  it('says what to do when the address is missing', () => {
    expect(() => trialTarget({})).toThrow(/dashboard\.py --trial/);
  });

  it('refuses the live dashboard and anything off this computer', () => {
    expect(() => trialTarget({ ONAIR_TRIAL_URL: 'http://onair.local' })).toThrow(
      /never the live one/,
    );
    expect(() => trialTarget({ ONAIR_TRIAL_URL: 'https://onair.local:443' })).toThrow(
      /never the live one/,
    );
    expect(() => trialTarget({ ONAIR_TRIAL_URL: 'http://127.0.0.1' })).toThrow(/explicit port/);
    expect(() => trialTarget({ ONAIR_TRIAL_URL: 'nonsense' })).toThrow(/not an address/);
  });
});
