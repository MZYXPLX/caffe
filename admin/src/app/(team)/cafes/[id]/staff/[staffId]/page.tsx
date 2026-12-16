import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import { formatPkMobile } from '@/lib/phone';

import { updateStaff } from '../actions';
import { StaffForm } from '../StaffForms';

export const metadata: Metadata = { title: 'Edit staff · Commotion admin' };

export default async function EditStaffPage({ params }: PageProps<'/cafes/[id]/staff/[staffId]'>) {
  const { id, staffId } = await params;
  const { supabase } = await requireAdmin();
  const { data: member } = await supabase
    .from('cafe_staff')
    .select('id, cafe_id, display_name, role, users(phone), cafes(name)')
    .eq('id', staffId)
    .eq('cafe_id', id)
    .maybeSingle();
  if (!member) notFound();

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
          action={updateStaff.bind(null, member.cafe_id, member.id)}
          submitLabel="Save"
          cancelHref={cafeHref}
          initial={{
            display_name: member.display_name,
            role: member.role,
            phone: member.users?.phone ? formatPkMobile(member.users.phone) : '',
          }}
        />
      </div>
    </>
  );
}
