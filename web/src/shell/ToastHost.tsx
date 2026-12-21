import { useOnAir } from '../api';
import { Toast } from '../theme';

/**
 * The page's one toast: whatever the data layer holds in `toast` (raised with
 * `useOnAir().actions.toast(message, kind)`, which also clears it after a few seconds), drawn
 * with the theme's `Toast` under the header. The host is a polite live region, so a screen
 * reader hears "Link copied" without the focus moving.
 */
export function ToastHost() {
  const { toast } = useOnAir();
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toast ? <Toast key={toast.id} message={toast.message} tone={toast.kind} /> : null}
    </div>
  );
}
