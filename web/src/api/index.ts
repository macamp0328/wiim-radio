// The data layer: types, client, store and sample data arrive with #67. Keep changes here small.

export type ApiMode = 'sample' | 'live';

/**
 * `npm run dev` runs on sample data and needs no server. `npm run dev:trial` and a built page
 * talk to `/api` (a trial dashboard in the first case, the dashboard that serves the page in the
 * second).
 */
export const apiMode: ApiMode = import.meta.env.MODE === 'development' ? 'sample' : 'live';
