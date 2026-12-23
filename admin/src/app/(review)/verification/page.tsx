import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireReviewerOrAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  waitedFor,
  womanFilter,
  type UndeletedFile,
  type VerificationNumbers,
  type VerificationQueue,
  type WaitingRequest,
} from '@/lib/verification';

import { deleteAgain } from './actions';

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
              <td>
                {/* No prefetch: opening a request writes down that its video was looked at. */}
                <Link href={`/verification/${item.id}`} prefetch={false}>
                  {item.name}
                </Link>
                <div className="chip-row">
                  {item.new_picture ? <span className="chip">New picture</span> : null}
                  {item.video_there ? null : <span className="chip warn">Video missing</span>}
                </div>
              </td>
              <td>
                {waitedFor(item.sent_at)}
                <p className="muted small">{formatDateTime(item.sent_at)}</p>
              </td>
              <td>{item.says_woman ? 'Yes' : 'No'}</td>
              <td className="num">{item.earlier}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
                <td>{formatDate(row.day)}</td>
                <td>{row.seen}</td>
                <td>{row.not_now}</td>
                <td>{row.started}</td>
                <td>{row.finished}</td>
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
  searchParams: Promise<{ show?: string | string[] }>;
}) {
  const { supabase, isReviewer } = await requireReviewerOrAdmin();
  const { show } = await searchParams;
  const [numbersAnswer, queueAnswer] = await Promise.all([
    supabase.rpc('verification_numbers'),
    isReviewer ? supabase.rpc('verification_queue', { p_woman: womanFilter(show) }) : null,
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
