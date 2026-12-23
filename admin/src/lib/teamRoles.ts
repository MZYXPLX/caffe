// team_roles: who checks verifications, and who was taken off the team or off that, by whom
// (docs/contracts/sign-in.md, "The team").

import type { ReviewScope } from './verification';

export type TeamRoles = {
  reviewers: { person_id: string; name: string | null; scope: ReviewScope; since: string }[];
  /** The last 50, the newest first. Names are null for somebody who gave none, or left. */
  removed: { role: 'team' | 'reviewer'; name: string | null; by: string | null; at: string }[];
};

export const REVIEW_SCOPES: Record<ReviewScope, string> = {
  all: 'Everybody',
  women: 'People who say they are a woman',
  others: 'Everybody else',
};

export const REMOVED_ROLES: Record<TeamRoles['removed'][number]['role'], string> = {
  team: 'Commotion team',
  reviewer: 'Verifications',
};
