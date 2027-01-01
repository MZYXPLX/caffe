import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import {
  answerLabel,
  endedLabel,
  methodLabel,
  problemLabel,
  PROOF_LINK_SECONDS,
  refundLabel,
  ruleLabel,
  rupees,
  stateLabel,
  type TeamPayment,
} from '@/lib/paidEvents';

import { closePaymentReports } from '../actions';

export const metadata: Metadata = { title: 'Reported payment · Commotion admin' };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function ReportedPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { data, error } = await supabase.rpc('team_payment', { p_payment_id: id });
  if (error?.code === 'P0002') notFound();
  if (error || !data) {
    return (
      <div className="card">
        <p className="error" role="alert">
          Could not load the payment. Reload the page to try again.
        </p>
      </div>
    );
  }
  const { payment, event, terms, changes, details_read, reports, history } =
    data as unknown as TeamPayment;
  const open = reports.filter((report) => report.status === 'open').map((report) => report.id);
  const paths = [payment.proof, payment.old_proof].filter((path): path is string => path !== null);
  const { data: signed } =
    paths.length > 0
      ? await supabase.storage.from('payment-proofs').createSignedUrls(paths, PROOF_LINK_SECONDS)
      : { data: [] };

  return (
    <>
      <div className="page-head">
        <div>
          <p>
            <Link href="/people-reports">People reports</Link>
          </p>
          <h1>Reported payment</h1>
          <p className="muted">
            {payment.person?.name ?? 'Somebody who deleted their account'}, {event.title} by{' '}
            {event.community}, {formatDateTime(event.starts_at)}
          </p>
        </div>
        {open.length > 0 ? (
          <RowAction
            action={closePaymentReports.bind(null, id, open)}
            label="Close the reports"
            confirm="Close the reports on this payment? Nothing changes for either side."
          />
        ) : null}
      </div>
      <p className="muted small">
        Commotion cannot see whether money moved. This is what each side said.
      </p>

      <section className="card">
        <h2>Reports</h2>
        <ul className="report-list">
          {reports.map((report) => (
            <li key={report.id}>
              <p>
                {problemLabel(report.problem)}{' '}
                <span className="chip">{report.status === 'open' ? 'Open' : 'Closed'}</span>
              </p>
              {report.note ? <p>Note: {report.note}</p> : null}
              <p className="muted small">
                From {report.from === 'person' ? 'the person who paid' : 'an organiser'},{' '}
                {formatDateTime(report.at)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>The payment</h2>
        <p>
          {rupees(payment.rs)}. {stateLabel(payment.state)}.
        </p>
        {payment.ended ? <p>{endedLabel(payment.ended)}.</p> : null}
        {payment.refund ? <p>{refundLabel(payment.refund.state)}.</p> : null}
        <p className="muted small">
          {ruleLabel(payment.refund_rule)}.{' '}
          {payment.refund_text ? `The host added: ${payment.refund_text}` : ''}
        </p>
        <p className="muted small">
          Place held {formatDateTime(payment.held_at)}.{' '}
          {payment.proof_at ? `Last picture ${formatDateTime(payment.proof_at)}. ` : ''}
          {payment.checked_in
            ? 'They came: a host recorded them at the door.'
            : 'No host recorded them at the door.'}
        </p>
        {paths.length === 0 ? <p className="empty">No picture, or it was deleted.</p> : null}
        <div className="photo-row">
          {(signed ?? []).map((link, index) =>
            link.signedUrl ? (
              // A link that lasts ten minutes, to a private file: nothing for the image service to resize.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={link.path ?? index}
                src={link.signedUrl}
                alt={index === 0 ? 'The last proof they sent' : 'The first proof they sent'}
              />
            ) : (
              <p key={link.path ?? index} className="muted small">
                The picture did not load.
              </p>
            ),
          )}
        </div>
        <h3>What the host answered</h3>
        {payment.answers.length === 0 ? <p className="empty">Nothing yet.</p> : null}
        <ul className="report-list">
          {payment.answers.map((answer) => (
            <li key={answer.at}>
              <p>{answerLabel(answer)}</p>
              <p className="muted small">
                {answer.by ?? 'Somebody who left'}, {formatDateTime(answer.at)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Where they were told to pay</h2>
        {terms.number ? (
          <p>
            {methodLabel(terms)}. {terms.name}, {terms.number}
          </p>
        ) : (
          <p className="empty">These details were deleted.</p>
        )}
        <p className="muted small">
          Set by {terms.set_by}, {formatDateTime(terms.set_at)}. The price or details of this event
          were set {changes === 1 ? 'once' : `${changes} times`}. This person opened the details{' '}
          {details_read.times === 1 ? 'once' : `${details_read.times} times`}.
        </p>
      </section>

      <section className="card">
        <h2>Other payments of this event</h2>
        {history.length === 0 ? (
          <p className="empty">None.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Refund</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Person">{row.name ?? 'Deleted their account'}</td>
                    <td data-label="Amount" className="num">
                      {rupees(row.rs)}
                    </td>
                    <td data-label="Payment">{stateLabel(row.state)}</td>
                    <td data-label="Refund">{row.refund ? refundLabel(row.refund) : 'None'}</td>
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
