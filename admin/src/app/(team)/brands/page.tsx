import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';

export const metadata: Metadata = { title: 'Brands · Commotion admin' };

export default async function BrandsPage() {
  const { supabase } = await requireAdmin();
  const { data: brands, error } = await supabase
    .from('brands')
    .select('id, name, card_slots, reward_text, max_drinks_per_scan, cafes(count)')
    .order('name');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Brands</h1>
          <p className="muted">Each brand has one punch card, shared by all its cafés.</p>
        </div>
        <Link href="/brands/new" className="button">
          Add brand
        </Link>
      </div>
      <div className="card">
        {error ? (
          <p className="error" role="alert">
            Could not load brands. Reload the page to try again.
          </p>
        ) : !brands?.length ? (
          <p className="empty">No brands yet. Add the first one.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Card slots</th>
                  <th scope="col">Reward</th>
                  <th scope="col">Max drinks per scan</th>
                  <th scope="col">Cafés</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {brands.map((brand) => (
                  <tr key={brand.id}>
                    <td data-label="Name">{brand.name}</td>
                    <td data-label="Card slots" className="num">
                      {brand.card_slots}
                    </td>
                    <td data-label="Reward">{brand.reward_text}</td>
                    <td data-label="Max drinks per scan" className="num">
                      {brand.max_drinks_per_scan}
                    </td>
                    <td data-label="Cafés" className="num">
                      {brand.cafes[0]?.count ?? 0}
                    </td>
                    <td className="actions">
                      <Link href={`/brands/${brand.id}`}>Edit</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
