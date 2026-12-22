import type { Metadata } from 'next';

import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { DELETION_SOURCE_LABELS, type AccountDeletion } from '@/lib/validation/deletion';

import { DeleteAccount } from './DeleteAccount';

export const metadata: Metadata = { title: 'Delete an account · Commotion admin' };

export default async function DeleteAccountPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_account_deletions');
  const deletions = data as unknown as AccountDeletion[] | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Delete an account</h1>
          <p className="muted">
            For someone who asks us on WhatsApp or by email. In the app, people can delete their own
            account from Settings.
          </p>
        </div>
      </div>

      <DeleteAccount />

      <section className="card" aria-labelledby="deleted-title">
        <h2 id="deleted-title">Deleted by the team</h2>
        <p className="muted small">The last 50. We do not keep whose accounts they were.</p>
        {error || !deletions ? (
          <p className="error" role="alert">
            Could not load the list. Reload the page to try again.
          </p>
        ) : deletions.length === 0 ? (
          <p className="empty">The team has not deleted any accounts yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Deleted by</th>
                  <th scope="col">Asked by</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {deletions.map((deletion) => (
                  <tr key={deletion.id}>
                    <td className="num">{formatDateTime(deletion.deleted_at)}</td>
                    <td>{deletion.deleted_by ?? 'No name'}</td>
                    <td>{DELETION_SOURCE_LABELS[deletion.source]}</td>
                    <td>{deletion.note || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
