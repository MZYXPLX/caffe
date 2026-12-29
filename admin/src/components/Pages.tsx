import Link from 'next/link';

import { PAGE_SIZE } from '@/lib/cardAsks';

/** Previous and next for a long list. `query` is the rest of the address, such as the search. */
export function Pages({
  path,
  query = {},
  page,
  total,
}: {
  path: string;
  query?: Record<string, string>;
  page: number;
  total: number;
}) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1 && page === 1) return null;
  const href = (n: number) => {
    const kept = Object.entries(query).filter(([, value]) => value !== '');
    return `${path}?${new URLSearchParams([...kept, ['page', String(n)]])}`;
  };
  return (
    <div className="form-actions" role="navigation" aria-label="Pages">
      {page > 1 ? (
        <Link href={href(Math.min(page - 1, last))} className="button secondary compact">
          Previous
        </Link>
      ) : null}
      <span className="muted small">
        Page {page} of {last}
      </span>
      {page < last ? (
        <Link href={href(page + 1)} className="button secondary compact">
          Next
        </Link>
      ) : null}
    </div>
  );
}
