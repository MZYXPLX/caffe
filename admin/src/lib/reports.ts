// Review reports as team_review_reports returns them, and the words the page uses for them.

export type OpenReport = {
  id: string;
  source: 'customer' | 'cafe';
  reason: string;
  note: string;
  created_at: string;
  answer_by: string;
};

export type ReportedReview = {
  review_id: string;
  answer_by: string;
  cafe: string;
  area: string;
  writer: string;
  stars: number;
  body: string;
  created_at: string;
  edited_at: string;
  reports: OpenReport[];
};

export type AnsweredReport = {
  id: string;
  status: 'dismissed' | 'removed';
  source: 'customer' | 'cafe';
  reason: string;
  cafe: string;
  writer: string;
  stars: number;
  body: string;
  resolved_at: string;
  resolved_by: string | null;
};

export type ReviewReports = { open: ReportedReview[]; answered: AnsweredReport[] };

export const REPORT_SOURCES = { customer: 'A customer', cafe: 'The café' } as const;

export const REPORT_ANSWERS = {
  dismissed: 'Dismissed, the review stays',
  removed: 'Review removed',
} as const;

export const REMOVE_CONFIRM =
  'Remove this review? This cannot be undone. Nobody sees it any more, the café’s rating is worked out again without it, every open report on it is answered, and its writer cannot review this café again.';

export function starsLabel(stars: number): string {
  return stars === 1 ? '1 star' : `${stars} stars`;
}

function count(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** What is left of the 3 days: "2 days 4 hours left", or "Late by 5 hours". */
export function timeLeft(answerBy: string, now = new Date()): { late: boolean; label: string } {
  const minutes = Math.floor((new Date(answerBy).getTime() - now.getTime()) / 60_000);
  const late = minutes < 0;
  const hours = Math.floor(Math.abs(minutes) / 60);
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  const span =
    hours === 0
      ? 'less than an hour'
      : [days ? count(days, 'day') : '', rest ? count(rest, 'hour') : ''].filter(Boolean).join(' ');
  if (late) return { late, label: `Late by ${span}` };
  return { late, label: hours === 0 ? 'Less than an hour left' : `${span} left` };
}
