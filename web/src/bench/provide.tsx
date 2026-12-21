import type { ReactNode } from 'react';
import { isSampleSetName, OnAirSample } from '../api';

/**
 * What the bench wraps around a state's piece when its page has no `provide` of its own: the data
 * layer's sample provider. A state that names a `sample` (one of `SAMPLE_SET_NAMES`: "stopped",
 * "padded", ...) reads that set; one that names none reads `house`. Actions act on the sample and
 * never touch the network or a speaker. A name nobody knows also reads `house` (the bench says so
 * under the state's name).
 */
export function provideSample(children: ReactNode, sample?: string): ReactNode {
  return <OnAirSample set={isSampleSetName(sample) ? sample : 'house'}>{children}</OnAirSample>;
}
