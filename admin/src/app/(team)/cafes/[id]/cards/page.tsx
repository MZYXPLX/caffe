import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { batchName, type CardBatch } from '@/lib/cards';
import { formatDate } from '@/lib/format';

import { makeCards, withdrawCards } from './actions';
import { MakeCards } from './MakeCards';

export const metadata: Metadata = { title: 'Printed cards · Commotion admin' };

export default async function CardsPage({ params }: PageProps<'/cafes/[id]/cards'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const [{ data: cafe }, { data, error }] = await Promise.all([
    supabase.from('cafes').select('id, name').eq('id', id).maybeSingle(),
    supabase.rpc('team_card_batches', { p_cafe_id: id }),
  ]);
  if (!cafe) notFound();
  const batches = (data ?? []) as unknown as CardBatch[];

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href={`/cafes/${cafe.id}`}>{cafe.name}</Link>
          </p>
          <h1>Printed cards</h1>
        </div>
        <Link href={`/cafes/${cafe.id}/cards/table-code`} className="button secondary">
          Code for tables and the counter
        </Link>
      </div>

      <MakeCards action={makeCards.bind(null, cafe.id)} />

      <section className="card" aria-labelledby="batches-title">
        <h2 id="batches-title">Batches</h2>
        {error ? (
          <p className="error" role="alert">
            Could not load the batches. Reload the page to try again.
          </p>
        ) : batches.length === 0 ? (
          <p className="empty">No cards made for this café yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Batch</th>
                  <th scope="col">Made</th>
                  <th scope="col">Unused</th>
                  <th scope="col">On now</th>
                  <th scope="col">Used</th>
                  <th scope="col">Ran out</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td className="num">{batchName(batch)}</td>
                    <td className="small">
                      {formatDate(batch.made_at)}
                      {batch.made_by ? ` by ${batch.made_by}` : ''}
                    </td>
                    <td className="num">{batch.unused}</td>
                    <td className="num">{batch.on}</td>
                    <td className="num">{batch.used}</td>
                    <td className="num">{batch.over}</td>
                    <td className="actions">
                      {batch.withdrawn_at ? (
                        <span className="muted small">
                          Withdrawn {formatDate(batch.withdrawn_at)}
                        </span>
                      ) : (
                        <RowAction
                          action={withdrawCards.bind(null, cafe.id, batch.id)}
                          label="Withdraw"
                          variant="danger"
                          confirm={`Withdraw ${batchName(batch).toLowerCase()}? Every card of it that nobody used stops working at once. This cannot be undone.`}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">
          Withdraw a batch when its cards are lost or stolen. Visits already recorded stay.
        </p>
      </section>
    </>
  );
}
