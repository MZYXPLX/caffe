import type { Metadata } from 'next';
import Link from 'next/link';

import { StatusChip } from '@/components/StatusChip';
import { requireAdmin } from '@/lib/auth';
import { chosenCafes, willBeTold, type CardAsks } from '@/lib/cardAsks';

import { giveCard } from './actions';
import { GiveCardForm } from './GiveCardForm';

export const metadata: Metadata = { title: 'Give a punch card · Commotion admin' };

/** For one café from its page, or for the ones ticked in the list: /cafes/give-card?cafe=…&cafe=… */
export default async function GiveCardPage({ searchParams }: PageProps<'/cafes/give-card'>) {
  const { supabase } = await requireAdmin();
  const chosen = chosenCafes((await searchParams).cafe);
  const [asksAnswer, brandsAnswer, ownBrands] = await Promise.all([
    supabase.rpc('team_card_asks', { p_cafe_ids: chosen, p_limit: 200 }),
    supabase.from('brands').select('id, name, card_slots').order('name'),
    supabase.from('cafes').select('brand_id').in('id', chosen),
  ]);
  const asks = asksAnswer.data as unknown as CardAsks | null;
  const cafes = asks?.cafes ?? [];
  const withCard = cafes.filter((cafe) => cafe.has_card);
  const notLive = cafes.some((cafe) => cafe.status !== 'live');

  // A café can have a brand and no card yet: then that brand is ready to choose.
  const brandIds = new Set(ownBrands.data?.map((cafe) => cafe.brand_id));
  const [ownBrand] = brandIds;
  const initial: Record<string, string> = {
    brand_id: brandIds.size === 1 && ownBrand ? ownBrand : '',
    name: cafes.length === 1 ? (cafes[0]?.name ?? '') : '',
  };
  const count = cafes.length === 1 ? (cafes[0]?.name ?? '') : `${cafes.length} cafés`;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/cafes">Cafés</Link>
          </p>
          <h1>Give a punch card</h1>
          <p className="muted">
            From then on the café gives punches, and it is new on the map for 30 days.
          </p>
        </div>
      </div>
      <div className="card">
        {asksAnswer.error || brandsAnswer.error || !asks ? (
          <p className="error" role="alert">
            Could not load the cafés. Reload the page to try again.
          </p>
        ) : cafes.length === 0 ? (
          <p className="empty">
            No café chosen. Tick one or more in <Link href="/cafes?card=without">the list</Link>.
          </p>
        ) : withCard.length > 0 ? (
          <p className="empty">
            {withCard.map((cafe) => cafe.name).join(', ')}{' '}
            {withCard.length === 1 ? 'has a punch card' : 'have a punch card'} already. Choose again
            in <Link href="/cafes?card=without">the list</Link>.
          </p>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Café</th>
                    <th scope="col">Area</th>
                    <th scope="col">Status</th>
                    <th scope="col">Will be told</th>
                  </tr>
                </thead>
                <tbody>
                  {cafes.map((cafe) => (
                    <tr key={cafe.id}>
                      <td data-label="Café">{cafe.name}</td>
                      <td data-label="Area">{cafe.area}</td>
                      <td data-label="Status">
                        <StatusChip status={cafe.status} />
                      </td>
                      <td data-label="Will be told" className="num">
                        {cafe.waiting}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              <strong>{willBeTold(asks.people)}</strong>
              {cafes.length > 1 && asks.people > 0
                ? ' Somebody who asked at two of these cafés gets a notification for each.'
                : ''}
              {notLive ? ' A café that is not live tells them on the day it goes live.' : ''}
            </p>
            <GiveCardForm
              action={giveCard.bind(
                null,
                cafes.map((cafe) => cafe.id),
              )}
              brands={brandsAnswer.data ?? []}
              initial={initial}
              confirm={`Give ${count} a punch card? ${willBeTold(asks.people)}`}
            />
          </>
        )}
      </div>
    </>
  );
}
