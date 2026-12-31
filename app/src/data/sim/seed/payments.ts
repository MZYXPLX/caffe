// No event has a price at the start of the world, and the team has let nobody charge yet. The boards of
// paid events (../boards/payments) set both.
import type { PaymentsPart } from '../types';

export const seedPayments = (): PaymentsPart => ({
  allowed: [],
  prices: [],
  payments: [],
  reports: [],
  seq: 0,
});
