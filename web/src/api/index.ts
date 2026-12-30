// The data layer (issue #67): one typed client and store for today's API, with sample data.
//
//   import { useOnAir, OnAirSample, songKey } from '../../api';
//
// Features read `useOnAir()` and never fetch by themselves. `README` in web/ says how to pick a
// sample set in `npm run dev` (`?sample=stopped`) and how a bench state or a test uses one.

export type ApiMode = 'sample' | 'live';

/** `npm run dev` runs on sample data and needs no server. `dev:trial` and a build talk to `/api`. */
export function apiModeFor(mode: string): ApiMode {
  return mode === 'development' ? 'sample' : 'live';
}

export const apiMode: ApiMode = apiModeFor(import.meta.env.MODE);

export type { AudioEvent, PhoneAudio, SampleAudio } from './audio';
export { createBrowserAudio, createSampleAudio } from './audio';
export type { CastOptions } from './casting';
export type { CastPhase } from './castMachine';
export type { SampleSender } from './castSender';
export { createSampleSender } from './castSender';
export { type CastLine, lineText, rowLine, whereLine } from './castWords';
export type { ApiError, Client, ClientOptions, Fetch, Result } from './client';
export { createClient, READ_TIMEOUT, WRITE_TIMEOUT } from './client';
export type { DeviceWord, SoundWord } from './device';
export { deviceWord, isPhone, PHONE_SIDE, soundWord } from './device';
export type { SampleSet, SampleSetName } from './fixtures/sets';
export { isSampleSetName, SAMPLE_PLACE, SAMPLE_SET_NAMES, sampleSet } from './fixtures/sets';
export {
  clock,
  dayLabel,
  describeDevice,
  formatWhen,
  heldQuiet,
  hourLabel,
  isSong,
  leaderOf,
  needsLook,
  PIE_GRACE,
  type Progress,
  SONG_FILLER,
  safeHref,
  showName,
  songKey,
  songProgress,
  songWords,
  sounds,
  stateOf,
  thenLine,
  wearsTree,
} from './helpers';
export { LOCAL_SLOT } from './local/pick';
export {
  askVolume,
  forgetEvened,
  isEvened,
  onEvenedChange,
  onVolumeAnswer,
  setEvened,
  VOLUME_READ_MS,
  volumeWorks,
} from './loudness';
export type { OnAirProviderProps } from './react';
export { OnAirProvider, sampleFromAddress, useOnAir, useServerClock } from './react';
export type { SampleServer, SampleServerOptions } from './sample';
export { createSampleServer, sampleHistory, sampleListeners } from './sample';
export { CastSample, type CastSampleOptions, createCastSample } from './sampleCast';
export type { OnAirSampleProps, SampleStore, SampleStoreOptions } from './sampleStore';
export { createSampleStore, OnAirSample } from './sampleStore';
export type { SharePayload } from './share';
export { buildSharePayload, copyText, nativeShare, publicShare } from './share';
export { hostedBuild, SITE_NAME, siteAddress, UNREACHABLE, UNREACHABLE_HOUSE } from './site';
export type {
  Actions,
  CastView,
  Connection,
  OnAir,
  Resource,
  ShareDone,
  StationRow,
  Store,
  StoreOptions,
  Toast,
  Unlocked,
} from './store';
export { createStore, OLD_AFTER_S, REFRESH_MS } from './store';
export * from './types';
