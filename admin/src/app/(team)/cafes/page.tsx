import type { Metadata } from 'next';
import Link from 'next/link';

import { StatusChip } from '@/components/StatusChip';
import { requireAdmin } from '@/lib/auth';

export const metadata: Metadata = { title: 'Cafés · Commotion admin' };

export default async function CafesPage() {
  const { supabase } = await requireAdmin();
  const { data: cafes, error } = await supabase
    .from('cafes')
    .select('id, name, area, city, status, brands(name), cafe_staff(role)')
    .is('cafe_staff.removed_at', null)
    .order('name');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cafés</h1>
          <p className="muted">Every partner café, whatever its status.</p>
        </div>
        <Link href="/cafes/new" className="button">
          Add café
        </Link>
      </div>
      <div className="card">
        {error ? (
          <p className="error" role="alert">
            Could not load cafés. Reload the page to try again.
          </p>
        ) : !cafes?.length ? (
          <p className="empty">No cafés yet. Add a brand first, then its cafés.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Brand</th>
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
                    <td>{cafe.name}</td>
                    <td>{cafe.brands?.name ?? 'None'}</td>
                    <td>
                      {cafe.area}
                      {cafe.city !== 'Lahore' ? `, ${cafe.city}` : ''}
                    </td>
                    <td>
                      <StatusChip status={cafe.status} />
                    </td>
                    <td className="num">
                      {cafe.cafe_staff.length}{' '}
                      {cafe.cafe_staff.some((member) => member.role === 'owner') ? null : (
                        <span className="chip warn">No owner</span>
                      )}
                    </td>
                    <td className="actions">
                      <Link href={`/cafes/${cafe.id}`}>Open</Link>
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
