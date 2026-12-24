import { sentence } from './sentence';

/** The tones a toast has: the same three kinds the data layer's toast has. */
export type ToastTone = 'ok' | 'warn' | 'error';

/**
 * One message on a plate. Presentational only: the page has exactly one toast, held by the data
 * layer (`useOnAir().toast`, raised with `actions.toast(message, kind)`), and the shell draws it
 * with this part under the header.
 */
export function Toast({ message, tone = 'ok' }: { message: string; tone?: ToastTone }) {
  return (
    <div className="toast" data-tone={tone}>
      {sentence(message)}
    </div>
  );
}
