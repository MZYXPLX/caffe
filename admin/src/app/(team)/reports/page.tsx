import type { Metadata } from 'next';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  REMOVE_CONFIRM,
  REPORT_ANSWERS,
  REPORT_SOURCES,
  starsLabel,
  timeLeft,
  type ReportedReview,
  type ReviewReports,
} from '@/lib/reports';

import { dismissReports, removeReview } from './actions';

export const metadata: Metadata = { title: 'Review reports · Commotion admin' };

function ReviewCard({ review }: { review: ReportedReview }) {
  const left = timeLeft(review.answer_by);
  const edited = review.edited_at !== review.created_at;
  return (
    <article className="card">
      <div className="page-head">
        <div>
          <h2>{review.cafe}</h2>
          <p className="muted small">{review.area}</p>
        </div>
        <span className={left.late ? 'chip warn' : 'chip'}>{left.label}</span>
      </div>
      <p>
        {starsLabel(review.stars)} from {review.writer}, {formatDate(review.created_at)}
        {edited ? `, edited ${formatDate(review.edited_at)}` : ''}
      </p>
      <p className={review.body ? 'review-text' : 'review-text muted'}>
        {review.body || 'No text, stars only.'}
      </p>
      <ul className="report-list">
        {review.reports.map((report) => (
          <li key={report.id}>
            <p>
              {REPORT_SOURCES[report.source]} reported it: {report.reason}
            </p>
            {report.note ? <p>Note: {report.note}</p> : null}
            <p className="muted small">{formatDateTime(report.created_at)}</p>
          </li>
        ))}
      </ul>
      <div className="form-actions">
        <RowAction
          action={dismissReports.bind(
            null,
            review.reports.map((report) => report.id),
          )}
          label="Dismiss, keep the review"
        />
        <RowAction
          action={removeReview.bind(null, review.review_id)}
          label="Remove review"
          variant="danger"
          confirm={REMOVE_CONFIRM}
        />
      </div>
    </article>
  );
}

export default async function ReportsPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_review_reports');
  const reports = data as unknown as ReviewReports | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Review reports</h1>
          <p className="muted">
            Each report is answered within 3 days. The one due soonest is first.
          </p>
        </div>
      </div>
      {error || !reports ? (
        <div className="card">
          <p className="error" role="alert">
            Could not load the reports. Reload the page to try again.
          </p>
        </div>
      ) : (
        <>
          {reports.open.length === 0 ? (
            <div className="card">
              <p className="empty">No reports waiting.</p>
            </div>
          ) : (
            reports.open.map((review) => <ReviewCard key={review.review_id} review={review} />)
          )}
          <section className="card">
            <h2>Answered</h2>
            {reports.answered.length === 0 ? (
              <p className="empty">No report has been answered yet.</p>
            ) : (
              <>
                <p className="muted small">The last 50, newest first.</p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Café</th>
                        <th scope="col">Review</th>
                        <th scope="col">Report</th>
                        <th scope="col">Answer</th>
                        <th scope="col">Answered by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.answered.map((report) => (
                        <tr key={report.id}>
                          <td data-label="Café">{report.cafe}</td>
                          <td data-label="Review">
                            {starsLabel(report.stars)} from {report.writer}
                            {report.body ? <p className="muted small">{report.body}</p> : null}
                          </td>
                          <td data-label="Report">
                            {REPORT_SOURCES[report.source]}: {report.reason}
                          </td>
                          <td data-label="Answer">{REPORT_ANSWERS[report.status]}</td>
                          <td data-label="Answered by">
                            {report.resolved_by ?? 'Name not known'}
                            <p className="muted small">{formatDateTime(report.resolved_at)}</p>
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
