// Payment reads for the screens (D127). No copy is kept: what is held, until when and what the
// organisers said is only ever the server's answer of now (D122). Writes: `paymentsData()`.
import { useCallback } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';
import type { EventPayments, MyPayment, PaymentsWaiting } from './types/payments';
import { useData, type Loaded } from './useData';

const TOPICS: Topic[] = ['account', 'events', 'clock', 'verification'];

export const paymentsData = () => dataSource().payments;

export function useMyPayment(eventId: string | undefined): Loaded<MyPayment | null> {
  const load = useCallback(async () => (eventId ? paymentsData().mine(eventId) : null), [eventId]);
  return useData(load, TOPICS);
}

export function useEventPayments(eventId: string | undefined): Loaded<EventPayments | null> {
  const load = useCallback(async () => (eventId ? paymentsData().list(eventId) : null), [eventId]);
  return useData(load, TOPICS);
}

/** What waits at the organiser's events; null when it could not be read. */
export function usePaymentsWaiting(): PaymentsWaiting[] | null {
  const load = useCallback(() => paymentsData().waiting(), []);
  const loaded = useData(load, TOPICS);
  return loaded.status === 'ready' ? loaded.data : null;
}

/** Whether this person may put a price on an event. */
export function useMayCharge(): Loaded<boolean> {
  const load = useCallback(() => paymentsData().mayCharge(), []);
  return useData(load, TOPICS);
}
