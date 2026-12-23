// One-time links: how somebody becomes an owner, an organiser, a co-host or a member of the team
// (docs/contracts/sign-in.md, "Links"). The server makes the code and gives it once.

import { dbErrorMessage } from './dbErrors';
import {
  failed,
  requiredText,
  text,
  type FieldErrors,
  type FormSource,
  type FormState,
  type Parsed,
} from './validation/form';

export type LinkRole = 'owner' | 'barista' | 'organiser' | 'co-host' | 'team';

export const LINK_ROLE_LABELS: Record<LinkRole, string> = {
  owner: 'Owner',
  barista: 'Barista',
  organiser: 'Organiser',
  'co-host': 'Co-host',
  team: 'Commotion team',
};

export const LINK_NAME_MAX = 40;

/** What a link is for. Which roles go with it, the server checks again. */
export type LinkTarget =
  | { kind: 'cafe'; cafeId: string }
  /** An entry in the staff list that has no account yet. */
  | { kind: 'staff'; cafeId: string; staffId: string }
  | { kind: 'community'; communityId: string }
  | { kind: 'team' };

export const LINK_ROLES: Record<LinkTarget['kind'], readonly LinkRole[]> = {
  cafe: ['owner'],
  staff: ['barista', 'owner'],
  community: ['organiser', 'co-host'],
  team: ['team'],
};

/** From team_make_role_link. The code and the address are in this answer and nowhere else. */
export type MadeLink = {
  id: string;
  role: LinkRole;
  name: string;
  code: string;
  url: string;
  expires_at: string;
};

/** A row of team_role_links. */
export type RoleLink = {
  id: string;
  role: LinkRole;
  name: string;
  state: 'open' | 'used' | 'withdrawn' | 'expired';
  /** Names. Null when that person has none, or has left. */
  made_by: string | null;
  made_at: string;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
  withdrawn_at: string | null;
};

export const LINK_STATE_LABELS: Record<RoleLink['state'], string> = {
  open: 'Not used yet',
  used: 'Used',
  withdrawn: 'Withdrawn',
  expired: 'Lapsed',
};

export type LinkFormState = FormState & { link?: MadeLink };

export function parseLinkForm(
  form: FormSource,
  kind: LinkTarget['kind'],
): Parsed<{ name: string; role: LinkRole }> {
  const errors: FieldErrors = {};
  const roles = LINK_ROLES[kind];

  const name = text(form, 'name');
  const nameError = requiredText(name, 'a name', LINK_NAME_MAX);
  if (nameError) errors.name = nameError;

  // A form with one role does not ask for it.
  const role = roles.length === 1 ? roles[0] : roles.find((value) => value === text(form, 'role'));
  if (!role) errors.role = 'Choose a role.';

  if (failed(errors) || !role) return { ok: false, errors };
  return { ok: true, data: { name, role } };
}

/** The arguments of team_make_role_link for a target. */
export function linkPlace(target: LinkTarget): {
  p_cafe_id?: string;
  p_community_id?: string;
  p_staff_id?: string;
} {
  switch (target.kind) {
    case 'cafe':
      return { p_cafe_id: target.cafeId };
    case 'staff':
      return { p_cafe_id: target.cafeId, p_staff_id: target.staffId };
    case 'community':
      return { p_community_id: target.communityId };
    case 'team':
      return {};
  }
}

const REFUSALS: Record<string, string> = {
  name_taken:
    'Someone at this café already has that name. Add a surname or initial so the counter list can tell them apart.',
  full: 'This community has three organisers and co-hosts, the most it can have.',
  staff_gone: 'This person was removed or got an account in the meantime. Reload the page.',
  closed:
    'This link was used, withdrawn or had run out in the meantime. The list is up to date now.',
};

type LinkErrorLike = { code?: string; message?: string; details?: string | null };

/** Copy for a refused link. The same words mean other things elsewhere, so the code decides too. */
export function linkErrorMessage(error: LinkErrorLike): string {
  const own = error.code === 'CF103' || error.code === '55000';
  return (own && REFUSALS[error.details ?? '']) || dbErrorMessage(error);
}
