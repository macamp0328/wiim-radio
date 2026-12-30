// The real station faces (web/src/features/screensaver/faces) as strings, how far each signal reaches (air.ts), and the real
// map's projection, for build.mjs to put into the page.
import { renderToStaticMarkup } from 'react-dom/server';
import { StationFace } from '../../../../../web/src/features/screensaver/faces/StationFace';
import { airOf } from '../../../../../web/src/features/screensaver/air';
import { KM, project } from '../../../../../web/src/features/map/geo';

export { airOf, KM, project };

export function face(station: Parameters<typeof StationFace>[0]['station'], singing: boolean): string {
  return renderToStaticMarkup(<StationFace station={station} singing={singing} still />);
}
