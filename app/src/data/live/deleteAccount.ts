// Deleting the account on the server, with the fresh sign-in that proves who it is: the edge
// function, which also ends the link with Apple, or the database itself when that cannot be reached.
import type { freshFor } from '../../lib/freshSignIn';
import type { DeleteResult } from '../types/account';

type Refusal = { code?: string; details?: string | null };

/** The function's own refusal; null when it was not reached, or failed itself. */
async function refusalOf(error: unknown): Promise<Refusal | null> {
  const { context } = error as { context?: { json?: () => Promise<unknown> } };
  try {
    const body = (await context?.json?.()) as { error?: Refusal } | undefined;
    return body?.error?.code && body.error.code !== 'server_error' ? body.error : null;
  } catch {
    return null;
  }
}

/** Null for "there is no such account any more": an earlier try worked and its answer was lost. */
export function refusedDelete({ code, details }: Refusal): DeleteResult | null {
  switch (code) {
    case '42501':
      return null;
    case 'CF050':
      return { ok: false, reason: details === 'new_sign_in' ? 'newSignIn' : 'signIn' };
    case 'CF051':
      return { ok: false, reason: 'blocked' };
    default:
      return { ok: false, reason: 'unavailable' };
  }
}

export async function deleteWith(
  { aside, apple }: NonNullable<ReturnType<typeof freshFor>>,
  /** Whether Apple is one of the account's sign-ins. */
  hasApple: boolean,
): Promise<DeleteResult> {
  const { data, error } = await aside.functions.invoke<{ status: string; apple: string }>(
    'delete-account',
    { body: apple ? { apple } : {} },
  );
  if (!error) return { ok: true, appleLeft: data?.apple === 'not_revoked' };

  const refusal = await refusalOf(error);
  if (refusal) return refusedDelete(refusal) ?? { ok: true };

  const direct = await aside.rpc('delete_my_account');
  if (!direct.error) return { ok: true, appleLeft: hasApple };
  // No code: the network failed, and nothing is known to have changed.
  if (!direct.error.code) throw direct.error;
  return refusedDelete(direct.error) ?? { ok: true, appleLeft: hasApple };
}
