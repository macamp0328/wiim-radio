import type { ReactNode } from 'react';

/**
 * What the bench wraps around a state's piece when its page has no `provide` of its own. The one
 * seam for a default over every piece: the data layer (#67) lets a provider override the data
 * for a subtree, and this is where that provider goes once, so no feature page repeats it.
 * Today it adds nothing.
 */
export function provideSample(children: ReactNode, _sample?: string): ReactNode {
  return children;
}
