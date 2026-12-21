import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type ToastTone = 'info' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

/** How long a toast stays, in ms. */
export const TOAST_MS = 2600;

/** One message on a dark plate. Presentational: the provider decides when it shows. */
export function Toast({ message, tone = 'info' }: { message: string; tone?: ToastTone }) {
  return (
    <div className="toast" data-tone={tone}>
      {message}
    </div>
  );
}

type ShowToast = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<ShowToast | null>(null);

/**
 * Mounts the one place toasts appear (under the header) and lets any part of the page raise
 * one with `useToast()`. The shell mounts it once; the host is a polite live region, so a
 * screen reader hears "Link copied" without the focus moving.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const held = timers.current;
    return () => {
      for (const t of held) clearTimeout(t);
      held.clear();
    };
  }, []);

  const show = useCallback<ShowToast>((message, tone = 'info') => {
    const id = next.current++;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setItems((list) => list.filter((item) => item.id !== id));
    }, TOAST_MS);
    timers.current.add(timer);
  }, []);

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-host" role="status" aria-live="polite">
        {items.map((item) => (
          <Toast key={item.id} message={item.message} tone={item.tone} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast('Link copied')`. Does nothing where no provider is mounted. */
export function useToast(): ShowToast {
  return useContext(ToastContext) ?? (() => undefined);
}
