/** Whose Commotion account a staff member or organiser uses. There is no number to show. */
export function AccountCell({
  userId,
  name,
  banned,
  none,
}: {
  userId: string | null;
  name: string | null | undefined;
  /** Null when the bans could not be read. */
  banned: Set<string> | null;
  /** Said when there is no account. */
  none: string;
}) {
  if (!userId) return <span className="muted">{none}</span>;
  return (
    <>
      {name ?? <span className="muted">Linked, no name yet</span>}{' '}
      {banned?.has(userId) ? <span className="chip banned">Banned</span> : null}
    </>
  );
}

/** Says so when a banned account might go unmarked. */
export function BansNotLoaded({ banned }: { banned: Set<string> | null }) {
  return banned ? null : (
    <p className="error" role="alert">
      Could not check for banned accounts. Reload the page to try again.
    </p>
  );
}
