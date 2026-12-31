import type { Metadata } from 'next';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { oneOf } from '@/lib/cardAsks';
import { putBackConfirm, wasPutBack, type DeletedAccount } from '@/lib/deletedAccounts';
import { formatDate, formatDateTime } from '@/lib/format';
import { wholeNumber } from '@/lib/validation/form';

import { putBack } from './actions';

export const metadata: Metadata = { title: 'Deleted accounts · Commotion admin' };

export default async function DeletedAccountsPage({
  searchParams,
}: PageProps<'/deleted-accounts'>) {
  const { supabase } = await requireAdmin();
  const query = await searchParams;
  const search = oneOf(query.find);
  const left = wholeNumber(oneOf(query.left));
  const { data, error } = await supabase.rpc('team_deleted_accounts', { p_search: search });
  const accounts = data as unknown as DeletedAccount[] | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Deleted accounts</h1>
          <p className="muted">
            People who deleted their account in the last 30 days. Put one back only when the person
            asks for it. After 30 days it is erased for good.
          </p>
        </div>
      </div>
      {left === null ? null : (
        <p className="form-notice" role="status">
          {wasPutBack(left)}
        </p>
      )}
      <section className="card">
        <form action="/deleted-accounts" className="form-actions" role="search">
          <input
            type="search"
            name="find"
            defaultValue={search}
            aria-label="Name"
            placeholder="Search by name"
          />
          <button type="submit" className="button secondary compact">
            Search
          </button>
        </form>
        {error || !accounts ? (
          <p className="error" role="alert">
            Could not load the accounts. Reload the page to try again.
          </p>
        ) : accounts.length === 0 ? (
          <p className="empty">
            {search ? 'Nobody found.' : 'Nobody deleted their account in the last 30 days.'}
          </p>
        ) : (
          <>
            <p className="muted small">The newest 50 are here. Search for anybody else.</p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Deleted</th>
                    <th scope="col">Erased on</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id}>
                      <td data-label="Person">
                        {account.name ?? <span className="muted">No name</span>}{' '}
                        {account.banned ? <span className="chip banned">Banned</span> : null}
                        <p className="muted small">
                          On Commotion since {formatDate(account.since)}
                        </p>
                      </td>
                      <td data-label="Deleted" className="small">
                        {formatDateTime(account.deleted_at)}
                      </td>
                      <td data-label="Erased on" className="small">
                        {formatDate(account.erase_after)}
                      </td>
                      <td className="actions">
                        <RowAction
                          action={putBack.bind(null, account.id)}
                          label="Put back"
                          confirm={putBackConfirm(account)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
