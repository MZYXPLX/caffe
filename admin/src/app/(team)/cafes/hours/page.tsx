import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { hoursToFields } from '@/lib/validation/hours';

import { GeneralHoursForm } from './GeneralHoursForm';

export const metadata: Metadata = { title: 'General opening hours · Commotion admin' };

export default async function GeneralHoursPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_general_hours');
  const general = data as unknown as { hours: unknown; changed_at: string } | null;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/cafes">Cafés</Link>
          </p>
          <h1>General opening hours</h1>
          <p className="muted">
            Shown with &quot;Not confirmed&quot; for every café whose own hours we do not know.
            Change them here for Ramadan, for example.
          </p>
        </div>
      </div>
      <div className="card">
        {error || !general ? (
          <p className="error" role="alert">
            Could not load the hours. Reload the page to try again.
          </p>
        ) : (
          <>
            <p className="muted small">Last changed {formatDate(general.changed_at)}.</p>
            <GeneralHoursForm initial={hoursToFields(general.hours)} />
          </>
        )}
      </div>
    </>
  );
}
