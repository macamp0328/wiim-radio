// The real station faces (web/src/features/screensaver/faces) as strings, and the real map's
// projection, for build.mjs to put into the page.
import { renderToStaticMarkup } from 'react-dom/server';
import { StationFace } from '../../../../../web/src/features/screensaver/faces/StationFace';
import { COAST, COUNTRY_HIGH, COUNTRY_WIDE, LAKES, STATE_LINES } from '../../../../../web/src/features/map/country';
import { project } from '../../../../../web/src/features/map/geo';

export const country = { COAST, STATE_LINES, LAKES, wide: COUNTRY_WIDE, high: COUNTRY_HIGH };
export { project };

export function face(station: Parameters<typeof StationFace>[0]['station'], singing: boolean): string {
  return renderToStaticMarkup(<StationFace station={station} singing={singing} still={false} />);
}
