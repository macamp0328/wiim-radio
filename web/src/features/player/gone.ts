// The signal is gone: which of the ways it can be, and what each place says of it. The paper over the
// deck tells it in full; the toast, the map and the screensaver say it where a screen covers the deck.
import type { OnAir, StationRow } from '../../api';
import { shortName } from '../keys/what';

export interface Gone {
  station: StationRow;
  /**
   * `silent`: it never made a sound, so it may not play where the listener is, or where their VPN
   * comes out. The browser does not say why, so the words do not claim to know (#307).
   * `trying`: it dropped, and is being got back. `lost`: it dropped, and that is over.
   * `refused`: the browser would not start it. The signal is fine.
   */
  how: 'silent' | 'trying' | 'lost' | 'refused';
  /** It had played, and every try to get it back failed with the device online: a VPN, perhaps. */
  spent: boolean;
  /** Somebody pressed for this try: it did not stop by itself a moment ago. */
  asked: boolean;
}

/** Null while there is nothing wrong, and always on the Mac's page, which plays nothing here. */
export function goneFrom({
  publicSite,
  phone,
  stations,
}: Pick<OnAir, 'publicSite' | 'phone' | 'stations'>): Gone | null {
  const station = stations.find((s) => s.slot === phone.slot);
  const trying = phone.status === 'loading' && Boolean(phone.lost);
  if (!publicSite || !station || !(trying || phone.status === 'error')) return null;
  return {
    station,
    how: phone.unheard ? 'silent' : trying ? 'trying' : phone.lost ? 'lost' : 'refused',
    spent: Boolean(phone.spent),
    asked: trying && !phone.catching,
  };
}

/** What happened, in a few large words, where the station is named beside them. */
export const HEADS: Record<Gone['how'], string> = {
  silent: 'Not reaching you',
  trying: 'Signal lost',
  lost: 'Signal lost',
  refused: 'It would not start',
};

const HAPPENED: Record<Gone['how'], string> = {
  silent: 'is not reaching you',
  trying: 'lost its signal',
  lost: 'lost its signal',
  refused: 'would not start',
};

/** "KEXP is not reaching you". */
const happened = ({ station, how }: Gone) => `${shortName(station.name)} ${HAPPENED[how]}`;

/** The toast's words. It lies over screens with no station to tap, so it does not say "tap". */
export function goneToast(gone: Gone): string {
  const next = {
    silent: 'Try another station',
    trying: 'Trying again',
    lost: 'Try again, or another station',
    refused: 'Try again, or another station',
  }[gone.how];
  return `${happened(gone)}. ${next}`;
}

/** The sentence under the map, for as long as it is so. */
export function goneLine(gone: Gone): string {
  const next = {
    silent: 'Tap another station',
    trying: 'Trying again',
    lost: 'Tap it again, or another station',
    refused: 'Tap it again, or another station',
  }[gone.how];
  return `${happened(gone)}. ${next}.`;
}
