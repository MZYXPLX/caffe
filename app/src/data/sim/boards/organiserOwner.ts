// Boards of pages 13 (Organiser) and 14 (Café owner). Each page has its own file beside this one,
// so the two groups never share one; this file only puts them in the sheet's order.
import type { BoardSection } from './kit';
import { ORGANISER_SECTIONS } from './organiser';

export const ORGANISER_OWNER_SECTIONS: BoardSection[] = [...ORGANISER_SECTIONS];
