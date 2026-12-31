// Accounts that people deleted, as team_deleted_accounts returns them (docs/contracts/erase-and-ban.md).

export type DeletedAccount = {
  id: string;
  /** Null when they never gave one. */
  name: string | null;
  /** When they joined, which tells two people with one name apart. */
  since: string;
  deleted_at: string;
  /** From then on it is erased for good. */
  erase_after: string;
  banned: boolean;
};

export const putBackConfirm = ({ name }: Pick<DeletedAccount, 'name'>): string =>
  `Put back the account of ${name ?? 'this person'}? Everybody sees it as before, and they can sign in again. They are not told.`;

/** Shown once it is back. `left`: how many things could not come back. */
export function wasPutBack(left: number): string {
  const back = 'The account is back, and the person can sign in again.';
  if (left === 0) return back;
  return `${back} ${left === 1 ? '1 thing' : `${left} things`} could not come back, such as a place at an event that is full now.`;
}
