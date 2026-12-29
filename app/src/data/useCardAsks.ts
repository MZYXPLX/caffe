// "Ask for a punch card here" for the screens (docs/LAUNCH-FLOWS.md, flow 5).
import { useCallback } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';
import type { CardAsksSource } from './types/cardAsks';
import { useData, type Loaded } from './useData';

export const cardAsksData = (): CardAsksSource => dataSource().cardAsks;

const ASKS: Topic[] = ['account', 'cardAsks'];
const nothing = () => Promise.resolve(null);

/** The cafés this person asked for, kept on the phone. `on` false reads nothing: the café has a card. */
export function useCardAsks(on: boolean): Loaded<string[] | null> {
  const load = useCallback(() => (on ? cardAsksData().mine() : nothing()), [on]);
  return useData(load, ASKS, on ? 'cardAsks' : undefined);
}
