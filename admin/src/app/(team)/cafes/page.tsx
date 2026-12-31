import type { Metadata } from 'next';
import Link from 'next/link';

import { CardGiven } from '@/components/CardGiven';
import { Pages } from '@/components/Pages';
import { StatusChip } from '@/components/StatusChip';
import { requireAdmin } from '@/lib/auth';
import { oneOf, PAGE_SIZE, pageOf, type TeamCafe, type TeamCafes } from '@/lib/cardAsks';

export const metadata: Metadata = { title: 'Cafés · Commotion admin' };

const CARD_FILTER: Record<string, boolean | undefined> = { with: true, without: false };

export default async function CafesPage({ searchParams }: PageProps<'/cafes'>) {
  const { supabase } = await requireAdmin();
  const query = await searchParams;
  const find = oneOf(query.find);
  const card = oneOf(query.card);
  const page = pageOf(query.page);
  const { data, error } = await supabase.rpc('team_cafes', {
    p_search: find,
    p_card: CARD_FILTER[card],
    p_offset: (page - 1) * PAGE_SIZE,
    p_limit: PAGE_SIZE,
  });
  const list = data as unknown as TeamCafes | null;
  const filtered = find !== '' || card !== '';

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cafés</h1>
          <p className="muted">
            Every café, with a punch card or without one, whatever its status.{' '}
            <Link href="/cafes/hours">General opening hours</Link>
          </p>
        </div>
        <Link href="/cafes/new" className="button">
          Add café
        </Link>
      </div>
      <CardGiven told={query.told} />
      <div className="card">
        <form action="/cafes" className="form-actions" role="search">
          <input
            type="search"
            name="find"
            defaultValue={find}
            aria-label="Name"
            placeholder="Search by name"
          />
          <select name="card" defaultValue={card} aria-label="Punch card">
            <option value="">With a punch card or without</option>
            <option value="with">With a punch card</option>
            <option value="without">Without a punch card</option>
          </select>
          <button type="submit" className="button secondary compact">
            Search
          </button>
        </form>
        {error || !list ? (
          <p className="error" role="alert">
            Could not load cafés. Reload the page to try again.
          </p>
        ) : list.cafes.length === 0 ? (
          <p className="empty">
            {filtered || page > 1 ? 'No café matches.' : 'No cafés yet. Add the first one.'}
          </p>
        ) : (
          <Cafes cafes={list.cafes} />
        )}
        {list ? (
          <Pages path="/cafes" query={{ find, card }} page={page} total={list.total} />
        ) : null}
      </div>
    </>
  );
}

/** The tick boxes choose cafés for their punch card. Nothing happens before the next page. */
function Cafes({ cafes }: { cafes: TeamCafe[] }) {
  const canChoose = cafes.some((cafe) => !cafe.has_card);
  return (
    <form action="/cafes/give-card" className="stack">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Choose</span>
              </th>
              <th scope="col">Name</th>
              <th scope="col">Punch card</th>
              <th scope="col">Asked for one</th>
              <th scope="col">Area</th>
              <th scope="col">Status</th>
              <th scope="col">Staff</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {cafes.map((cafe) => (
              <tr key={cafe.id}>
                <td>
                  {cafe.has_card ? null : (
                    <input
                      type="checkbox"
                      name="cafe"
                      value={cafe.id}
                      aria-label={`Choose ${cafe.name}`}
                    />
                  )}
                </td>
                <td data-label="Name">
                  <Link href={`/cafes/${cafe.id}`}>{cafe.name}</Link>
                </td>
                <td data-label="Punch card">
                  {cafe.has_card ? cafe.brand : <span className="chip">None</span>}
                </td>
                <td data-label="Asked for one" className="num">
                  {cafe.asked}
                </td>
                <td data-label="Area">
                  {cafe.area}
                  {cafe.city !== 'Lahore' ? `, ${cafe.city}` : ''}
                </td>
                <td data-label="Status">
                  <StatusChip status={cafe.status} />
                </td>
                <td data-label="Staff" className="num">
                  {cafe.staff}{' '}
                  {cafe.has_card && !cafe.has_owner ? (
                    <span className="chip warn">No owner</span>
                  ) : null}
                </td>
                <td className="actions">
                  <Link href={`/cafes/${cafe.id}`}>Open</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canChoose ? (
        <div className="form-actions">
          <button type="submit" className="button secondary">
            Give a punch card
          </button>
          <span className="muted small">
            To the cafés ticked here. The next page says how many people will be told.
          </span>
        </div>
      ) : null}
    </form>
  );
}
