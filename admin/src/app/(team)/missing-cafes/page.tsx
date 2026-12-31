import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { answerText, areasText, peopleText, type MissingCafes } from '@/lib/missingCafes';

import { answerMissingCafe, reopenMissingCafe } from './actions';
import { AnswerForm } from './AnswerForm';

export const metadata: Metadata = { title: 'Missing cafés · Commotion admin' };

export default async function MissingCafesPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_missing_cafes');
  const missing = data as unknown as MissingCafes | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Missing cafés</h1>
          <p className="muted">
            Cafés people looked for in the app and could not find. The most asked for is first.
          </p>
        </div>
      </div>
      {error || !missing ? (
        <div className="card">
          <p className="error" role="alert">
            Could not load the list. Reload the page to try again.
          </p>
        </div>
      ) : (
        <>
          <section className="card">
            <h2>To look at</h2>
            <p className="muted small">
              Add the café on the Cafés page first, then choose Added here. If somebody names it
              again after that, it comes back. Not a café stays off the list.
            </p>
            {missing.open.length === 0 ? (
              <p className="empty">Nobody is missing a café.</p>
            ) : (
              <>
                {missing.open_total > missing.open.length ? (
                  <p className="muted small">
                    The first {missing.open.length} of {missing.open_total}.
                  </p>
                ) : null}
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Café</th>
                        <th scope="col">Neighbourhood</th>
                        <th scope="col">Asked by</th>
                        <th scope="col">
                          <span className="sr-only">Answer</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {missing.open.map((cafe) => (
                        <tr key={cafe.key}>
                          <td data-label="Café">
                            {cafe.name}
                            {cafe.added_before ? (
                              <p className="muted small">
                                Added on {formatDate(cafe.added_before.at)}
                                {cafe.added_before.cafe ? (
                                  <>
                                    {' as '}
                                    <Link href={`/cafes/${cafe.added_before.cafe.id}`}>
                                      {cafe.added_before.cafe.name}
                                    </Link>
                                  </>
                                ) : null}
                                , and named again since
                              </p>
                            ) : null}
                          </td>
                          <td data-label="Neighbourhood">{areasText(cafe.areas)}</td>
                          <td data-label="Asked by">
                            {peopleText(cafe.people)}
                            <p className="muted small">Last on {formatDate(cafe.last_asked)}</p>
                          </td>
                          <td>
                            <AnswerForm
                              action={answerMissingCafe.bind(null, cafe.key)}
                              matches={cafe.matches}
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
          <section className="card">
            <h2>Answered</h2>
            {missing.answered.length === 0 ? (
              <p className="empty">No name has been answered yet.</p>
            ) : (
              <>
                <p className="muted small">The last 50, newest first.</p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Café</th>
                        <th scope="col">Asked by</th>
                        <th scope="col">Answer</th>
                        <th scope="col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {missing.answered.map((cafe) => (
                        <tr key={cafe.key}>
                          <td data-label="Café">{cafe.name}</td>
                          <td data-label="Asked by">{peopleText(cafe.people)}</td>
                          <td data-label="Answer">
                            {answerText(cafe)}
                            {cafe.cafe ? (
                              <>
                                {' as '}
                                <Link href={`/cafes/${cafe.cafe.id}`}>{cafe.cafe.name}</Link>
                              </>
                            ) : null}
                            <p className="muted small">{formatDateTime(cafe.answered_at)}</p>
                          </td>
                          <td className="actions">
                            <RowAction
                              action={reopenMissingCafe.bind(null, cafe.key)}
                              label="Put back on the list"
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
      )}
    </>
  );
}
