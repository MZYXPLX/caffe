// A printed one-time card on the customer's phone (docs/contracts/one-time-cards.md, "For the app").
import type { CheckInVisit } from './wallet';

/** Why a card gave no punches. Nothing says who used it. */
export type PrintedCardRefusal =
  | {
      status: 'not_on' | 'used' | 'over' | 'withdrawn' | 'undone' | 'staff_here';
      cafeName: string;
    }
  | { status: 'not_a_card' }
  | { status: 'too_many_tries'; tryAgainAt: string | null };

export type PrintedCardResult =
  | {
      status: 'added';
      cafe: { id: string; name: string };
      /** For the success moment; null when the visit was recorded but could not be read back. */
      visit: CheckInVisit | null;
    }
  | PrintedCardRefusal
  /** The session has ended: sign in, then the same card again. */
  | { status: 'signed_out' };

/** A card to scan with no camera. The simulated world only. */
export type SimulatedCard = {
  label: string;
  note: string;
  /** The card's text, as the camera would read it. */
  read(): Promise<string>;
};
