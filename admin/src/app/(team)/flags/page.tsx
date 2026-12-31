import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';
import { FLAG_ANSWERS, FLAG_KINDS, flagText, OPEN_MAX, type Flag, type Flags } from '@/lib/flags';
import { formatDate, formatDateTime } from '@/lib/format';

import { answerFlag } from './actions';
import { FlagForm } from './FlagForm';

export const metadata: Metadata = { title: 'Flags · Commotion admin' };

/** The café, and the event with its community, each a link to its page here. */
function Where({ flag }: { flag: Flag }) {
  return (
    <>
      {flag.cafe ? <Link href={`/cafes/${flag.cafe.id}`}>{flag.cafe.name}</Link> : 'No café'}
      {flag.event ? (
        <>
          , {flag.event.title} on {formatDate(flag.event.starts_at)}, by{' '}
          <Link href={`/communities/${flag.event.community_id}`}>{flag.event.community}</Link>
        </>
      ) : null}
    </>
  );
}

export default async function FlagsPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_flags');
  const flags = data as unknown as Flags | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Flags</h1>
          <p className="muted">
            Patterns worth a look. A flag stops nothing and nobody outside the team sees it. The
            newest is first.
          </p>
        </div>
      </div>
      {error || !flags ? (
        <div className="card">
          <p className="error" role="alert">
            Could not load the flags. Reload the page to try again.
          </p>
        </div>
      ) : (
        <>
          {flags.open.length === 0 ? (
            <div className="card">
              <p className="empty">No flags waiting.</p>
            </div>
          ) : (
            flags.open.map((flag) => (
              <article className="card" key={flag.id}>
                <div className="page-head">
                  <div>
                    <h2>{FLAG_KINDS[flag.kind]}</h2>
                    <p className="muted small">
                      <Where flag={flag} />
                    </p>
                  </div>
                  <span className="muted small">{formatDateTime(flag.created_at)}</span>
                </div>
                <p>{flagText(flag)}</p>
                <FlagForm action={answerFlag.bind(null, flag.id)} />
              </article>
            ))
          )}
          {flags.open.length >= OPEN_MAX ? (
            <p className="muted small">
              These are the newest {OPEN_MAX}. Older ones show as you answer these.
            </p>
          ) : null}
          <section className="card">
            <h2>Answered</h2>
            {flags.answered.length === 0 ? (
              <p className="empty">No flag has been answered yet.</p>
            ) : (
              <>
                <p className="muted small">The last 50, newest first.</p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Flag</th>
                        <th scope="col">Where</th>
                        <th scope="col">Answer</th>
                        <th scope="col">Answered by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flags.answered.map((flag) => (
                        <tr key={flag.id}>
                          <td data-label="Flag">
                            {FLAG_KINDS[flag.kind]}
                            <p className="muted small">{flagText(flag)}</p>
                          </td>
                          <td data-label="Where">
                            <Where flag={flag} />
                            <p className="muted small">{formatDate(flag.created_at)}</p>
                          </td>
                          <td data-label="Answer">
                            {flag.status === 'open' ? '' : FLAG_ANSWERS[flag.status]}
                            {flag.note ? <p className="muted small">{flag.note}</p> : null}
                          </td>
                          <td data-label="Answered by">
                            {flag.resolved_by ?? 'Name not known'}
                            <p className="muted small">{formatDateTime(flag.resolved_at ?? '')}</p>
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
