import Link from 'next/link';

import { formatDateTime } from '@/lib/format';
import { eventLine, REPORT_KINDS, type ReportedThing } from '@/lib/peopleReports';
import { timeLeft } from '@/lib/reports';

import { FlagForm } from '../flags/FlagForm';
import { answerCommunityReports } from './actions';

/** A community or an event people reported (12.11), as it was then, and the team's answer. */
export function CommunityReportCard({ item }: { item: ReportedThing }) {
  const left = timeLeft(item.answer_by);
  const last = item.reports.at(-1);
  const now = last?.snapshot;
  return (
    <article className="card">
      <div className="page-head">
        <div>
          <h2>{item.name}</h2>
          <p className="muted small">
            {REPORT_KINDS[item.kind]}
            {last && item.kind === 'event' ? ` · ${eventLine(last)}` : ''}
            {now?.starts_at ? ` · ${formatDateTime(now.starts_at)}` : ''}
          </p>
        </div>
        <div className="row-actions">
          {item.unsafe ? <span className="chip warn">Feels unsafe</span> : null}
          <span className={left.late ? 'chip warn' : 'chip'}>{left.label}</span>
        </div>
      </div>
      <ul className="report-list">
        {item.reports.map((report) => (
          <li key={report.id}>
            <p>{report.reason}</p>
            {report.note ? <p>Note: {report.note}</p> : null}
            <p className="muted small">{formatDateTime(report.created_at)}</p>
          </li>
        ))}
      </ul>
      {now?.about || now?.whatsapp ? (
        <section>
          <h3>What it said when it was last reported</h3>
          {now.about ? <p className="review-text">{now.about}</p> : null}
          {now.whatsapp ? <p className="muted small">WhatsApp group: {now.whatsapp}</p> : null}
        </section>
      ) : null}
      {now?.community_id ? (
        <p>
          <Link href={`/communities/${now.community_id}`}>
            {item.kind === 'event' ? 'Look at its community' : 'Look at the community'}
          </Link>
        </p>
      ) : null}
      <p className="muted small">
        Nothing was hidden by a report, and the organisers are told nothing. Hiding a community is
        on its page.
      </p>
      <FlagForm
        action={answerCommunityReports.bind(
          null,
          item.reports.map((report) => report.id),
        )}
        keptWith="the report"
      />
    </article>
  );
}
