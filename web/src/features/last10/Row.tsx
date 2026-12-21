import { formatWhen, type HistoryEntry, isSong, useOnAir } from '../../api';
import { SaveButton, ShareButton } from '../bottom-keys';
import { marginTime } from './when';

export interface RowProps {
  entry: HistoryEntry;
  /** The station's name, for Save and Share. */
  station: string;
  /** This is what the station has on at this moment. */
  onNow: boolean;
  /** The server's clock, for "today". */
  now: Date;
  /** Where the line sits, so that the lines arrive one after another. */
  place: number;
}

/** One ruled line of the paper: when, what, and for a song the keys to save and share it. */
export function Row({ entry, station, onNow, now, place }: RowProps) {
  const { isSaved } = useOnAir();
  // A show that stands where a song would has nothing to save or share.
  const song = isSong(entry);
  const saved = song && isSaved(entry.title, entry.artist);
  const at = entry.started || entry.seen;
  const margin = marginTime(at, now);

  return (
    <li className="last10-row" style={{ animationDelay: `${place * 0.04}s` }}>
      <span className="last10-when">
        {onNow ? (
          'now'
        ) : (
          <time dateTime={new Date(at * 1000).toISOString()}>
            <span aria-hidden="true">
              {margin.day ? <span className="last10-day">{margin.day}</span> : null}
              {margin.time}
            </span>
            <span className="visually-hidden">{formatWhen(at, { now })}</span>
          </time>
        )}
      </span>
      <span className="last10-text">
        <span className="last10-title">{entry.title}</span>
        {entry.artist || saved ? (
          <span className="last10-sub">
            {entry.artist ? <span className="last10-artist">{entry.artist}</span> : null}
            {saved ? <span className="last10-saved">(saved)</span> : null}
          </span>
        ) : null}
      </span>
      {song ? (
        <span className="last10-keys">
          <SaveButton size="row" song={entry} station={station} />
          <ShareButton size="row" song={entry} station={station} />
        </span>
      ) : null}
    </li>
  );
}
