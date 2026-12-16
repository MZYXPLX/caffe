// Turns a PostgREST or Postgres error into copy for the Commotion team. Decide by code and
// constraint name, never by the English message.

type DbErrorLike = { code?: string; message?: string; details?: string | null } | null | undefined;

const CONSTRAINT_COPY: Record<string, string> = {
  cafe_staff_cafe_name_key:
    'Someone at this café already has that name. Add a surname or initial so the counter list can tell them apart.',
  cafe_staff_cafe_user_key:
    'This person is already on the staff list at this café, perhaps as removed staff. Add them back from the removed list instead.',
  cafe_staff_owner_has_account: 'An owner needs their own Commotion account.',
};

function constraintOf(error: NonNullable<DbErrorLike>): string | undefined {
  const text = `${error.message ?? ''} ${error.details ?? ''}`;
  return Object.keys(CONSTRAINT_COPY).find((name) => text.includes(`"${name}"`));
}

export function dbErrorMessage(error: DbErrorLike): string {
  if (!error) return 'Something went wrong. Try again.';
  const constraint = constraintOf(error);
  if (constraint) return CONSTRAINT_COPY[constraint] ?? 'That clashes with an existing record.';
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
