// Where the person stands with an event, as every event answer of the server has it under `mine`.
import type { MyRsvp } from '../types';

export type MineJson = { status: string; position?: number | null; walk_in?: boolean };

export const myRsvpOf = ({ status, position, walk_in: walkIn }: MineJson): MyRsvp => {
  switch (status) {
    case 'waitlist':
      return { status, position: position ?? 1 };
    case 'going':
    case 'held':
      return walkIn ? { status, walkIn } : { status };
    case 'pending':
    case 'declined':
    case 'closed':
      return { status };
    default:
      return { status: 'none' };
  }
};
