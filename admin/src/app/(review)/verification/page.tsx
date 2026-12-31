import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireReviewerOrAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  answeredBy,
  changeLabel,
  waitedFor,
  womanFilter,
  type UndeletedFile,
  type VerificationNumbers,
  type VerificationQueue,
  type VerifiedPerson,
  type WaitingRequest,
} from '@/lib/verification';

import { changeDecision, deleteAgain } from './actions';
import { ChangeForms } from './ChangeForms';

export const metadata: Metadata = { title: 'Verification · Commotion admin' };

const FILTERS = [
  { show: undefined, label: 'Everybody' },
  { show: 'women', label: 'Women' },
  { show: 'others', label: 'Others' },
] as const;

function Queue({ waiting }: { waiting: WaitingRequest[] }) {
  if (waiting.length === 0) return <p className="empty">Nobody is waiting.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Waiting for</th>
            <th scope="col">Says they are a woman</th>
            <th scope="col">Earlier requests</th>
          </tr>
        </thead>
        <tbody>
          {waiting.map((item) => (
            <tr key={item.id}>
              <td data-label="Person">
                {/* No prefetch: opening a request writes down that its video was looked at. */}
                <Link href={`/verification/${item.id}`} prefetch={false}>
                  {item.name}
                </Link>
                <div className="chip-row">
                  {item.new_picture ? <span className="chip">New picture</span> : null}
                  {item.video_there ? null : <span className="chip warn">Video missing</span>}
                </div>
              </td>
              <td data-label="Waiting for">
                {waitedFor(item.sent_at)}
                <p className="muted small">{formatDateTime(item.sent_at)}</p>
              </td>
              <td data-label="Says they are a woman">{item.says_woman ? 'Yes' : 'No'}</td>
              <td data-label="Earlier requests" className="num">
                {item.earlier}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Verified({ people, search }: { people: VerifiedPerson[] | null; search: string }) {
  return (
    <section className="card">
      <div>
        <h2>Verified people</h2>
        <p className="muted small">
          Take an approval back, or correct whether somebody is a woman. The newest 50 are here.
          Search for anybody else.
        </p>
      </div>
      <form action="/verification" className="form-actions" role="search">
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
      {people === null ? (
        <p className="error" role="alert">
          Could not load the people. Reload the page to try again.
        </p>
      ) : people.length === 0 ? (
        <p className="empty">Nobody found.</p>
      ) : (
        <ul className="report-list">
          {people.map((person) => (
            <li key={person.person_id}>
              <p>
                {person.name}, {person.woman ? 'a woman' : 'not a woman'}
              </p>
              <p className="muted small">
                Approved {formatDateTime(person.approved_at)} by{' '}
                {answeredBy(person.approved_by, person.own)}
              </p>
              {person.changes.map((change) => (
                <p key={change.at} className="small">
                  {formatDateTime(change.at)}. {changeLabel(change)}
                </p>
              ))}
              <details>
                <summary>Change</summary>
                <ChangeForms
                  // A new answer starts with an empty note.
                  key={String(person.woman)}
                  action={changeDecision.bind(null, person.person_id)}
                  woman={person.woman}
                />
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NotDeleted({ files }: { files: UndeletedFile[] }) {
  if (files.length === 0) return null;
  return (
    <section className="card">
      <div className="page-head">
        <div>
          <h2>Not deleted yet</h2>
          <p className="muted small">
            These files should be gone. They are tried again every 10 minutes.
          </p>
        </div>
        <RowAction action={deleteAgain} label="Try again now" />
      </div>
      <ul className="report-list">
        {files.map((file) => (
          <li key={file.id}>
            <p>
              A {file.kind}, for {waitedFor(file.since)}{' '}
              {file.late ? <span className="chip warn">Late</span> : null}
            </p>
            <p className="muted small">
              {file.tries === 0
                ? 'Storage was not asked yet.'
                : `Storage was asked ${file.tries === 1 ? 'once' : `${file.tries} times`}.`}{' '}
              {file.last_error ? `The last error: ${file.last_error}.` : ''}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numbers({ days }: { days: VerificationNumbers['days'] }) {
  return (
    <section className="card">
      <div>
        <h2>By day</h2>
        <p className="muted small">
          The last two weeks. Saw it and Not now count each time the screen opened. Started and
          finished count each person once a day.
        </p>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Saw it</th>
              <th scope="col">Not now</th>
              <th scope="col">Started</th>
              <th scope="col">Finished</th>
            </tr>
          </thead>
          <tbody>
            {days.map((row) => (
              <tr key={row.day} className="num">
                <td data-label="Day">{formatDate(row.day)}</td>
                <td data-label="Saw it">{row.seen}</td>
                <td data-label="Not now">{row.not_now}</td>
                <td data-label="Started">{row.started}</td>
                <td data-label="Finished">{row.finished}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function VerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string | string[]; find?: string | string[] }>;
}) {
  const { supabase, isReviewer } = await requireReviewerOrAdmin();
  const { show, find } = await searchParams;
  const search = typeof find === 'string' ? find.trim() : '';
  const [numbersAnswer, queueAnswer, peopleAnswer] = await Promise.all([
    supabase.rpc('verification_numbers'),
    isReviewer ? supabase.rpc('verification_queue', { p_woman: womanFilter(show) }) : null,
    supabase.rpc('verification_people', { p_search: search }),
  ]);
  const numbers = numbersAnswer.data as unknown as VerificationNumbers | null;
  const queue = (queueAnswer?.data ?? null) as unknown as VerificationQueue | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Verification</h1>
          <p className="muted">
            People who want to join events and hangouts. Compare the picture with the video, then
            approve or decline. Who has waited longest comes first.
          </p>
        </div>
      </div>

      {isReviewer ? (
        <section className="card">
          {queue?.scope === 'all' ? (
            <nav aria-label="Show" className="chip-row">
              {FILTERS.map((filter) => (
                <Link
                  key={filter.label}
                  className="button secondary compact"
                  href={filter.show ? `/verification?show=${filter.show}` : '/verification'}
                  aria-current={womanFilter(show) === womanFilter(filter.show) ? 'page' : undefined}
                >
                  {filter.label}
                </Link>
              ))}
            </nav>
          ) : null}
          {queue ? (
            <Queue waiting={queue.waiting} />
          ) : (
            <p className="error" role="alert">
              Could not load the requests. Reload the page to try again.
            </p>
          )}
        </section>
      ) : (
        <section className="card">
          <p>
            Only reviewers see the requests, and this account is not one.
            {numbers
              ? ` ${numbers.waiting} waiting${numbers.oldest_at ? `, the first for ${waitedFor(numbers.oldest_at)}` : ''}.`
              : ''}
          </p>
          <p className="muted small">
            Someone with access to the database can add a reviewer. supabase/README.md says how.
          </p>
        </section>
      )}

      <Verified people={peopleAnswer.data as unknown as VerifiedPerson[] | null} search={search} />

      {numbers ? (
        <>
          <NotDeleted files={numbers.not_deleted} />
          <Numbers days={numbers.days} />
        </>
      ) : (
        <section className="card">
          <p className="error" role="alert">
            Could not load the numbers, or whether every video is deleted. Reload the page to try
            again.
          </p>
        </section>
      )}
    </>
  );
}
