import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { StatusChip } from '@/components/StatusChip';
import { requireAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { parsePoint } from '@/lib/location';
import { formatE164 } from '@/lib/phone';
import { hoursToFields } from '@/lib/validation/hours';
import { STAFF_ROLE_LABELS } from '@/lib/validation/staff';

import { saveCafe } from '../actions';
import { CafeForm } from '../CafeForm';
import { addStaff, removeStaff, restoreStaff, setPin } from './staff/actions';
import { PinForm, RowAction, StaffForm } from './staff/StaffForms';

export const metadata: Metadata = { title: 'Café · Caffe admin' };

export default async function CafePage({ params }: PageProps<'/cafes/[id]'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const { data: cafe } = await supabase
    .from('cafes')
    .select('id, brand_id, name, address, area, city, location, hours, status, brands(name)')
    .eq('id', id)
    .maybeSingle();
  if (!cafe) notFound();

  const [{ data: brands }, { data: staff, error: staffError }, { data: pins, error: pinsError }] =
    await Promise.all([
      supabase.from('brands').select('id, name').order('name'),
      supabase
        .from('cafe_staff')
        .select('id, display_name, role, removed_at, users(phone)')
        .eq('cafe_id', cafe.id)
        .order('display_name'),
      supabase.rpc('staff_pin_status', { p_cafe_id: cafe.id }),
    ]);

  const pinSetAt = new Map((pins ?? []).map((pin) => [pin.cafe_staff_id, pin.pin_set_at]));
  const current = (staff ?? []).filter((member) => !member.removed_at);
  const removed = (staff ?? []).filter((member) => member.removed_at);
  const point = parsePoint(cafe.location);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/cafes">Cafés</Link>
          </p>
          <h1>{cafe.name}</h1>
          <p className="muted">
            {cafe.brands?.name} · {cafe.area} <StatusChip status={cafe.status} />
          </p>
        </div>
      </div>

      <section className="card" aria-labelledby="staff-title">
        <h2 id="staff-title">Staff</h2>
        <p className="muted small">
          Baristas tap their name and PIN on the counter phone. Owners also manage the café from
          their own phone. A PIN unlocks counter jobs only.
        </p>
        {staffError ? (
          <p className="error" role="alert">
            Could not load staff. Reload the page to try again.
          </p>
        ) : current.length === 0 ? (
          <p className="empty">No staff yet. Add the owner first, then the baristas.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Role</th>
                  <th scope="col">Caffe account</th>
                  <th scope="col">PIN</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {current.map((member) => {
                  const setAt = pinSetAt.get(member.id);
                  return (
                    <tr key={member.id}>
                      <td>{member.display_name}</td>
                      <td>{STAFF_ROLE_LABELS[member.role]}</td>
                      <td className="num">
                        {member.users?.phone ? (
                          formatE164(member.users.phone)
                        ) : (
                          <span className="muted">None, counter phone only</span>
                        )}
                      </td>
                      <td>
                        {pinsError ? (
                          <span className="muted small">Unknown</span>
                        ) : setAt ? (
                          <span className="small">Set {formatDate(setAt)}</span>
                        ) : (
                          <span className="chip warn">Not set</span>
                        )}
                      </td>
                      <td className="actions">
                        <div className="row-actions">
                          <PinForm
                            action={setPin.bind(null, cafe.id, member.id)}
                            name={member.display_name}
                            hasPin={Boolean(setAt) || Boolean(pinsError)}
                          />
                          <Link
                            href={`/cafes/${cafe.id}/staff/${member.id}`}
                            className="button secondary compact"
                          >
                            Edit
                          </Link>
                          <RowAction
                            action={removeStaff.bind(null, cafe.id, member.id)}
                            label="Remove"
                            variant="danger"
                            confirm={`Remove ${member.display_name} from ${cafe.name}? They will no longer be able to use the counter phone.`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <h2>Add staff</h2>
        <StaffForm action={addStaff.bind(null, cafe.id)} submitLabel="Add staff" />

        {removed.length > 0 ? (
          <>
            <h2>Removed staff</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Role</th>
                    <th scope="col">Removed</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {removed.map((member) => (
                    <tr key={member.id}>
                      <td>{member.display_name}</td>
                      <td>{STAFF_ROLE_LABELS[member.role]}</td>
                      <td className="small">{formatDate(member.removed_at ?? '')}</td>
                      <td className="actions">
                        <RowAction
                          action={restoreStaff.bind(null, cafe.id, member.id)}
                          label="Add back"
                          confirm={`Add ${member.display_name} back to ${cafe.name}? Their old PIN will work again.`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      <section className="card" aria-labelledby="details-title">
        <h2 id="details-title">Details</h2>
        <CafeForm
          action={saveCafe.bind(null, cafe.id)}
          brands={brands ?? []}
          submitLabel="Save café"
          initial={{
            brand_id: cafe.brand_id,
            name: cafe.name,
            address: cafe.address ?? '',
            area: cafe.area,
            city: cafe.city,
            latitude: point ? String(point.lat) : '',
            longitude: point ? String(point.lng) : '',
            status: cafe.status,
            ...hoursToFields(cafe.hours),
          }}
        />
      </section>
    </>
  );
}
