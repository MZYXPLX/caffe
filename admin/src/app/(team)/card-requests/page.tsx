import type { Metadata } from 'next';
import Link from 'next/link';

import { Pages } from '@/components/Pages';
import { requireAdmin } from '@/lib/auth';
import { monthsLine, PAGE_SIZE, pageOf, type CardAsks } from '@/lib/cardAsks';

export const metadata: Metadata = { title: 'Card requests · Commotion admin' };

export default async function CardRequestsPage({ searchParams }: PageProps<'/card-requests'>) {
  const { supabase } = await requireAdmin();
  const page = pageOf((await searchParams).page);
  const { data, error } = await supabase.rpc('team_card_asks', {
    p_offset: (page - 1) * PAGE_SIZE,
    p_limit: PAGE_SIZE,
  });
  const asks = data as unknown as CardAsks | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Card requests</h1>
          <p className="muted">
            How many people tapped &quot;Ask for a punch card here&quot;, the most asked café first.
            Each person counts once per café. A café sees its own number, and nobody sees who asked.
          </p>
        </div>
      </div>
      <div className="card">
        {error || !asks ? (
          <p className="error" role="alert">
            Could not load the requests. Reload the page to try again.
          </p>
        ) : asks.cafes.length === 0 ? (
          <p className="empty">Nobody has asked for a punch card yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Café</th>
                  <th scope="col">Area</th>
                  <th scope="col">Asked</th>
                  <th scope="col">By month</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {asks.cafes.map((cafe) => (
                  <tr key={cafe.id}>
                    <td data-label="Café">
                      <Link href={`/cafes/${cafe.id}`}>{cafe.name}</Link>
                    </td>
                    <td data-label="Area">{cafe.area}</td>
                    <td data-label="Asked" className="num">
                      {cafe.asked}
                    </td>
                    <td data-label="By month" className="small">
                      {monthsLine(cafe.months)}
                    </td>
                    <td className="actions">
                      {cafe.has_card ? (
                        <span className="chip">Has a card</span>
                      ) : (
                        <Link href={`/cafes/give-card?cafe=${cafe.id}`}>Give a punch card</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {asks ? <Pages path="/card-requests" page={page} total={asks.total} /> : null}
      </div>
    </>
  );
}
