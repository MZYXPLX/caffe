import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AccountCell, BansNotLoaded } from '@/components/AccountCell';
import { RoleLinkForm } from '@/components/RoleLinkForm';
import { requireAdmin } from '@/lib/auth';
import { loadBannedIds } from '@/lib/bans';

import { updateStaff } from '../actions';
import { StaffForm } from '../StaffForms';

export const metadata: Metadata = { title: 'Edit staff · Commotion admin' };

export default async function EditStaffPage({ params }: PageProps<'/cafes/[id]/staff/[staffId]'>) {
  const { id, staffId } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: member }, banned] = await Promise.all([
    supabase
      .from('cafe_staff')
      .select(
        'id, cafe_id, user_id, display_name, role, removed_at, users(display_name), cafes(name)',
      )
      .eq('id', staffId)
      .eq('cafe_id', id)
      .maybeSingle(),
    loadBannedIds(supabase),
  ]);
  if (!member) notFound();
  const hasAccount = member.user_id !== null;

  const cafeHref = `/cafes/${member.cafe_id}`;
  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/cafes">Cafés</Link> / <Link href={cafeHref}>{member.cafes?.name}</Link>
          </p>
          <h1>{member.display_name}</h1>
        </div>
      </div>
      <div className="card">
        <StaffForm
          action={updateStaff.bind(null, member.cafe_id, member.id, hasAccount)}
          submitLabel="Save"
          cancelHref={cafeHref}
          withRole={hasAccount}
          initial={{ display_name: member.display_name, role: member.role }}
        />
      </div>

      <section className="card" aria-labelledby="account-title">
        <h2 id="account-title">Commotion account</h2>
        <BansNotLoaded banned={banned} />
        <p>
          <AccountCell
            userId={member.user_id}
            name={member.users?.display_name}
            banned={banned}
            none="None. They use the counter phone with their PIN."
          />
        </p>
        {hasAccount || member.removed_at ? null : (
          <>
            <h2>Link their account</h2>
            <p className="muted small">
              Not needed for the counter. Their account joins this entry when they use the link, and
              their PIN stays. This is also how a barista becomes an owner.
            </p>
            <RoleLinkForm
              target={{ kind: 'staff', cafeId: member.cafe_id, staffId: member.id }}
              nameLabel="Name on the counter phone"
              nameHint="It replaces the name above when they use the link."
              defaultName={member.display_name}
            />
          </>
        )}
      </section>
    </>
  );
}
