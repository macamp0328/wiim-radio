import { Fragment, useState } from 'react';
import { sentence } from './sentence';

/** The tones a toast has: the same three kinds the data layer's toast has. */
export type ToastTone = 'ok' | 'warn' | 'error';

/**
 * One message on a plate. Presentational only: the page has exactly one toast, held by the data
 * layer (`useOnAir().toast`, raised with `actions.toast(message, kind)`), and the shell draws it
 * with this part under the header.
 *
 * Another message, or the same one again, is another `id`: the plate stays, takes the new words and
 * gives a nudge. The words are new to the page even when they are the same, so they are read aloud again.
 */
export function Toast({
  message,
  tone = 'ok',
  id = 0,
  leaving,
}: {
  message: string;
  tone?: ToastTone;
  id?: number;
  leaving?: boolean;
}) {
  const [first] = useState(id);
  const nudge = id === first ? undefined : id % 2 ? 'odd' : 'even';
  return (
    <div className="toast" data-tone={tone} data-nudge={nudge} data-leaving={leaving || undefined}>
      <Fragment key={id}>{sentence(message)}</Fragment>
    </div>
  );
}
