// The list of cafés people could not find (team_missing_cafes, 20270121130000_missing_cafes.sql).
import type { FormState } from './validation/form';

type CafeRef = { id: string; name: string; area: string };

export type MissingCafe = {
  /** The name without spaces, capitals and accents: what an answer is given to. */
  key: string;
  /** As most people wrote it. */
  name: string;
  people: number;
  last_asked: string;
  areas: { area: string; people: number }[];
  /** Named again after the team said it was added; people counts those who did since. */
  added_before: { at: string; cafe: CafeRef | null } | null;
  /** Cafés that are here under such a name already. */
  matches: CafeRef[];
};

export type AnsweredCafe = {
  key: string;
  name: string;
  people: number;
  answer: 'added' | 'not_a_cafe';
  answered_at: string;
  cafe: CafeRef | null;
};

export type MissingCafes = { open: MissingCafe[]; open_total: number; answered: AnsweredCafe[] };

export const peopleText = (people: number) => (people === 1 ? '1 person' : `${people} people`);

/** "Gulberg (3), DHA", or that nobody said. */
export const areasText = (areas: MissingCafe['areas']) =>
  areas.length === 0
    ? 'Nobody said'
    : areas.map(({ area, people }) => (people > 1 ? `${area} (${people})` : area)).join(', ');

export const answerText = (answered: AnsweredCafe) =>
  answered.answer === 'not_a_cafe' ? 'Not a café' : 'Added';

type Answer = { answer: 'added' | 'not_a_cafe'; cafeId: string | null };
type Parsed = { ok: true; data: Answer } | { ok: false; state: Pick<FormState, 'message'> };

/** Which button was pressed, and for "Added" the café picked, if any. */
export function parseAnswer(form: FormData): Parsed {
  const answer = form.get('answer');
  const cafe = form.get('cafe_id');
  if (answer === 'not_a_cafe') return { ok: true, data: { answer, cafeId: null } };
  if (answer === 'added') {
    return { ok: true, data: { answer, cafeId: typeof cafe === 'string' && cafe ? cafe : null } };
  }
  return { ok: false, state: { message: 'Choose Added or Not a café.' } };
}
