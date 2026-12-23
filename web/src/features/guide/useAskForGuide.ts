import { useEffect } from 'react';
import type { GuideAnswer, Resource } from '../../api';
import { GUIDE_REFRESH_MS, GUIDE_RETRY_MS, GUIDE_WAIT_MS } from './scale';

/** Ask for the guide when it opens, again soon while it is being read, and now and then after. */
export function useAskForGuide(guide: Resource<GuideAnswer>, load: () => Promise<void>): void {
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (guide.loading) return;
    const wait = guide.error
      ? GUIDE_RETRY_MS
      : guide.data && !guide.data.ready
        ? GUIDE_WAIT_MS
        : GUIDE_REFRESH_MS;
    const timer = setTimeout(() => void load(), wait);
    return () => clearTimeout(timer);
  }, [guide, load]);
}
