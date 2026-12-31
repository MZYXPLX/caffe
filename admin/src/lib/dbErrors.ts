// Turns a PostgREST or Postgres error into copy for the Commotion team. Decide by code and
// constraint name, never by the English message.

type DbErrorLike = { code?: string; message?: string; details?: string | null } | null | undefined;

const CONSTRAINT_COPY: Record<string, string> = {
  cafe_staff_cafe_name_key:
    'Someone at this café already has that name. Add a surname or initial so the counter list can tell them apart.',
  cafe_staff_cafe_user_key:
    'This person is already on the staff list at this café, perhaps as removed staff. Add them back from the removed list instead.',
  cafe_staff_owner_has_account: 'An owner needs their own Commotion account.',
  cafes_card_needs_brand: 'A café with a punch card needs a brand.',
  communities_slug_key: 'Another community already uses this link name. Choose a different one.',
};

/** The word a server function puts in DETAIL when it refuses, for refusals with their own copy. */
const REFUSAL_COPY: Record<string, string> = {
  test_login: 'This is a test login. It may not have this role.',
  three_already: 'This community has three organisers and co-hosts, the most it can have.',
  name_taken: 'A community in the app already has this name.',
  no_change: 'Somebody corrected this in the meantime. Reload the page.',
  not_waiting: 'This request was answered or withdrawn in the meantime. Go back to the list.',
  flag_answered: 'Somebody on the team answered this flag in the meantime. Reload the page.',
  already_withdrawn: 'Somebody on the team withdrew this batch in the meantime. Reload the page.',
  last_one:
    'They are now the only person running this community. Reload the page, then remove them again if you are sure.',
  removed: 'This photo or message was removed before. Reload the page.',
  already_suspended: 'This person is suspended already. Reload the page.',
  report_answered: 'Somebody on the team answered this in the meantime. Reload the page.',
  own: 'This is your own request, so another reviewer answers it. Go back to the list.',
  answered: 'Somebody answered this request in the meantime. Go back to the list.',
  no_video:
    'The video or the picture is missing, so there is nothing to approve. Decline it, so that they can send another.',
  not_suspended: 'This suspension was lifted in the meantime. Reload the page.',
  already_banned: 'This person is banned already. Reload the page.',
  not_banned: 'This ban was lifted in the meantime. Reload the page.',
  cancelled:
    'This hangout was cancelled in the meantime. Dismiss the report, or answer it another way.',
  over: 'This hangout is over, so there is nothing to end. Dismiss the report, or answer it another way.',
  on_team: 'This person is on the Commotion team. Take them off the team first.',
  last_on_team: 'This is the only person on the team. Add somebody else first.',
  restored: 'This account was put back in the meantime. Reload the page.',
  erased: 'This account was erased for good, so it cannot come back.',
  phone_in_use:
    'This person has a new account with the same number, so the old one cannot come back.',
  sign_in_in_use:
    'This person has a new account with the same Google or Apple sign-in, so the old one cannot come back.',
  cafe: 'This café is not there any more. Reload the page.',
  no_card: 'This café has no punch card, so it has no staff and no counter phone.',
  has_card: 'Somebody gave one of these cafés a punch card in the meantime. Go back to the list.',
};

function constraintOf(error: NonNullable<DbErrorLike>): string | undefined {
  const text = `${error.message ?? ''} ${error.details ?? ''}`;
  return Object.keys(CONSTRAINT_COPY).find((name) => text.includes(`"${name}"`));
}

export function dbErrorMessage(error: DbErrorLike): string {
  if (!error) return 'Something went wrong. Try again.';
  const constraint = constraintOf(error);
  if (constraint) return CONSTRAINT_COPY[constraint] ?? 'That clashes with an existing record.';
  const refusal = error.details ? REFUSAL_COPY[error.details] : undefined;
  if (refusal) return refusal;
  switch (error.code) {
    case '23505':
      return 'That clashes with an existing record.';
    case '23514':
    case '22023':
      return 'Some values are outside what the database allows. Check the form and try again.';
    case '23503':
      return 'That refers to something that no longer exists. Reload the page and try again.';
    case '42501':
      return 'Your account is not allowed to do that.';
    case 'P0002':
      return 'That no longer exists. Reload the page and try again.';
    case 'PGRST116':
      return 'Nothing was saved. It may have been removed, or your account is not allowed to change it.';
    default:
      return 'Something went wrong. Try again.';
  }
}
