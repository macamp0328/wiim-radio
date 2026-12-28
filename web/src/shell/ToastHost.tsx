import { useOnAir } from '../api';
import { Toast, usePresence } from '../theme';

/** Out twice as fast as it came in (`toastOut` in motion.css). */
export const OUT_MS = 150;

/**
 * The page's one toast: whatever the data layer holds in `toast` (raised with
 * `useOnAir().actions.toast(message, kind)`, which also clears it after a few seconds), drawn
 * with the theme's `Toast` under the header. The host is a polite live region, so a screen
 * reader hears "Link copied" without the focus moving.
 */
export function ToastHost() {
  const { shown, leaving } = usePresence(useOnAir().toast, OUT_MS);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {shown ? (
        <Toast id={shown.id} message={shown.message} tone={shown.kind} leaving={leaving} />
      ) : null}
    </div>
  );
}
