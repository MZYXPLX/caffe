import type { Metadata } from 'next';

import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import {
  ALLOW_CONFIRM,
  answerLabel,
  decidedLabel,
  DISALLOW_CONFIRM,
  LIFT_CONFIRM,
  shareLabel,
  type PaidOrganiser,
  type PaidStop,
} from '@/lib/paidEvents';

import { decidePaidEvents } from './actions';
import { NoteForm } from './NoteForm';

export const metadata: Metadata = { title: 'Paid events · Commotion admin' };

function Organisers({ rows }: { rows: PaidOrganiser[] }) {
  if (rows.length === 0) return <p className="empty">Nobody found.</p>;
  return (
    <ul className="report-list">
      {rows.map((row) => (
        <li key={row.person_id}>
          <p>
            {row.name} {row.allowed ? <span className="chip">Can set prices</span> : null}
          </p>
          <p className="muted small">
            {row.communities.length > 0 ? row.communities.join(', ') : 'Runs no community now'}
          </p>
          <p className="muted small">
            {decidedLabel(row)}. {shareLabel(row.not_received, row.answered)}.
          </p>
          {row.note ? <p className="small">Note: {row.note}</p> : null}
          <NoteForm
            // A new answer starts with an empty note.
            key={String(row.allowed)}
            action={decidePaidEvents.bind(null, row.person_id, row.allowed ? 'stop' : 'allow')}
            label={row.allowed ? 'Stop paid events' : 'Allow paid events'}
            confirm={row.allowed ? DISALLOW_CONFIRM : ALLOW_CONFIRM}
            variant={row.allowed ? 'danger' : 'secondary'}
          />
        </li>
      ))}
    </ul>
  );
}

function Stops({ rows }: { rows: PaidStop[] }) {
  if (rows.length === 0) return <p className="empty">Nobody is stopped.</p>;
  return (
    <ul className="report-list">
      {rows.map((row) => (
        <li key={row.person_id}>
          <p>{row.name}</p>
          {row.answers.map((answer) => (
            <p key={`${answer.payment_id} ${answer.at}`} className="small">
              {answer.event}, {answer.community}. {answerLabel(answer)}
              <span className="muted">
                {' '}
                Said by {answer.by ?? 'somebody who left'}, {formatDateTime(answer.at)}.{' '}
                {answer.by
                  ? `Of this host, ${shareLabel(answer.host_not_received, answer.host_answered)}.`
                  : ''}
              </span>
            </p>
          ))}
          <NoteForm
            action={decidePaidEvents.bind(null, row.person_id, 'lift')}
            label="Lift the stop"
            confirm={LIFT_CONFIRM}
          />
        </li>
      ))}
    </ul>
  );
}

const NOT_LOADED = (
  <p className="error" role="alert">
    Could not load this list. Reload the page to try again.
  </p>
);

export default async function PaidEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ find?: string | string[] }>;
}) {
  const { supabase } = await requireAdmin();
  const { find } = await searchParams;
  const search = typeof find === 'string' ? find.trim() : '';
  const [organisersAnswer, stopsAnswer] = await Promise.all([
    supabase.rpc('team_paid_organisers', { p_search: search }),
    supabase.rpc('team_paid_stops'),
  ]);
  const organisers = organisersAnswer.data as unknown as PaidOrganiser[] | null;
  const stops = stopsAnswer.data as unknown as PaidStop[] | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Paid events</h1>
          <p className="muted">
            Who may put a price on an event. People pay the host straight, outside the app.
            Commotion never holds or returns money. A payment somebody reported is in People
            reports.
          </p>
        </div>
      </div>
      <section className="card">
        <h2>Organisers</h2>
        <form action="/paid-events" className="form-actions" role="search">
          <input
            type="search"
            name="find"
            defaultValue={search}
            aria-label="Name or community"
            placeholder="Name or community"
          />
          <button type="submit" className="button secondary compact">
            Search
          </button>
        </form>
        {organisers ? <Organisers rows={organisers} /> : NOT_LOADED}
      </section>
      <section className="card">
        <div>
          <h2>Stopped from paid events</h2>
          <p className="muted small">
            Hosts said twice that a payment from them did not arrive. Look at who said it, and how
            often that host does.
          </p>
        </div>
        {stops ? <Stops rows={stops} /> : NOT_LOADED}
      </section>
    </>
  );
}
