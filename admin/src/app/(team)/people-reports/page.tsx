import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  BAN_CONFIRM,
  CLEAR_PROMPT_CONFIRM,
  END_HANGOUT_CONFIRM,
  goneSince,
  hangoutLine,
  PEOPLE_ANSWERS,
  personId,
  PHOTO_LINK_SECONDS,
  photoPaths,
  REMOVE_MESSAGE_CONFIRM,
  REMOVE_PHOTO_CONFIRM,
  REPORT_KINDS,
  SUSPEND_CONFIRM,
  type BannedPerson,
  type PagePrompt,
  type PeopleReports,
  type ReportedThing,
} from '@/lib/peopleReports';
import { timeLeft } from '@/lib/reports';

import { dismissPeopleReports, liftBan, liftSuspension, takeStep } from './actions';
import { ChatCopy } from './ChatCopy';
import { CommunityReportCard } from './CommunityReportCard';
import { ReasonForm } from './ReasonForm';

export const metadata: Metadata = { title: 'People reports · Commotion admin' };

type Links = Map<string, string>;

function Photo({ path, links, alt }: { path: string; links: Links; alt: string }) {
  const url = links.get(path);
  // A link that lasts ten minutes, to a private file: nothing for the image service to resize.
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} /> : <p className="muted small">The photo did not load.</p>;
}

function Answer({ prompt }: { prompt: PagePrompt }) {
  return (
    <>
      <p className="muted small">{prompt.prompt}</p>
      <p className="review-text">{prompt.answer}</p>
    </>
  );
}

function ReportCard({
  item,
  links,
  bans,
}: {
  item: ReportedThing;
  links: Links;
  /** Null when the list did not load: then the button stays, and the server says so if need be. */
  bans: BannedPerson[] | null;
}) {
  const { person, page } = item;
  const about = personId(item);
  const banned = (bans ?? []).some((ban) => ban.person_id === about);
  const left = timeLeft(item.answer_by);
  const reportIds = item.reports.map((report) => report.id);
  const reported = item.kind === 'photo' ? item.reports[0]?.snapshot : undefined;
  const gone = goneSince(item);
  const hangout = item.kind === 'hangout' ? item.reports.at(-1) : undefined;
  return (
    <article className="card">
      <div className="page-head">
        <div>
          <h2>{person?.name ?? item.name ?? 'Somebody who left'}</h2>
          <p className="muted small">
            {REPORT_KINDS[item.kind]}
            {person
              ? ''
              : '. This person deleted their account. Their photos and this report are erased with it after 30 days.'}
          </p>
        </div>
        <div className="row-actions">
          {item.unsafe ? <span className="chip warn">Feels unsafe</span> : null}
          {banned ? <span className="chip paused">Banned</span> : null}
          {person?.suspended ? <span className="chip paused">Suspended</span> : null}
          <span className={left.late ? 'chip warn' : 'chip'}>{left.label}</span>
        </div>
      </div>
      {item.held ? (
        <p>Two people reported this photo, so others do not see it. Only Dismiss shows it again.</p>
      ) : null}
      {item.kind === 'message' && item.reports.some(({ snapshot }) => snapshot.photo) ? (
        <p>
          It has a photo, which only the person who sent it still sees. Only Dismiss shows it to the
          others again.
        </p>
      ) : null}
      <ul className="report-list">
        {item.reports.map((report) => (
          <li key={report.id}>
            <p>{report.reason}</p>
            {report.note ? <p>Note: {report.note}</p> : null}
            <p className="muted small">{formatDateTime(report.created_at)}</p>
            {item.kind === 'message' ? <ChatCopy reportId={report.id} /> : null}
          </li>
        ))}
      </ul>
      {item.kind === 'message' ? (
        <ReasonForm
          action={takeStep.bind(null, { step: 'message', messageId: item.thing }, reportIds)}
          label="Remove message"
          confirm={REMOVE_MESSAGE_CONFIRM}
          askAnswers={false}
        />
      ) : null}

      {hangout ? (
        <section>
          <h3>{hangout.snapshot.title}</h3>
          <p className="muted small">
            {hangout.snapshot.starts_at ? `${formatDateTime(hangout.snapshot.starts_at)} · ` : ''}
            {hangoutLine(hangout)}
          </p>
          <ReasonForm
            action={takeStep.bind(null, { step: 'hangout', hangoutId: item.thing }, reportIds)}
            label="End hangout"
            confirm={END_HANGOUT_CONFIRM}
            askAnswers={false}
          />
        </section>
      ) : null}

      {item.kind === 'payment' ? (
        <p>
          <Link href={`/paid-events/${item.thing}`}>Look at the payment</Link>
        </p>
      ) : null}

      {reported?.path ? (
        <section>
          <h3>The photo</h3>
          <div className="photo-row">
            <Photo path={reported.path} links={links} alt={`Reported photo of ${item.name}`} />
          </div>
          {reported.id && person ? (
            <ReasonForm
              action={takeStep.bind(null, { step: 'photo', photoId: reported.id }, reportIds)}
              label="Remove photo"
              confirm={REMOVE_PHOTO_CONFIRM}
              askAnswers={false}
            />
          ) : null}
        </section>
      ) : null}

      {item.kind === 'person' && person && page ? (
        <section>
          <h3>On the page now</h3>
          {page.photos.length + page.prompts.length === 0 ? (
            <p className="empty">No photos and no answers.</p>
          ) : null}
          <div className="photo-row">
            {page.photos.map((photo, index) => (
              <div key={photo.id}>
                <Photo path={photo.path} links={links} alt={`Photo ${index + 1} of ${item.name}`} />
                <ReasonForm
                  action={takeStep.bind(null, { step: 'photo', photoId: photo.id }, reportIds)}
                  label="Remove photo"
                  confirm={REMOVE_PHOTO_CONFIRM}
                />
              </div>
            ))}
          </div>
          {page.prompts.map((prompt) => (
            <div key={prompt.key}>
              <Answer prompt={prompt} />
              <ReasonForm
                action={takeStep.bind(
                  null,
                  { step: 'prompt', personId: person.id, prompt: prompt.key },
                  reportIds,
                )}
                label="Remove answer"
                confirm={CLEAR_PROMPT_CONFIRM}
              />
            </div>
          ))}
        </section>
      ) : null}

      {gone.photos.length + gone.prompts.length > 0 ? (
        <section>
          <h3>There when it was reported, gone since</h3>
          <div className="photo-row">
            {gone.photos.map((photo) => (
              <Photo
                key={photo.path}
                path={photo.path}
                links={links}
                alt={`Earlier photo of ${item.name}`}
              />
            ))}
          </div>
          {gone.prompts.map((prompt) => (
            <Answer key={`${prompt.key} ${prompt.answer}`} prompt={prompt} />
          ))}
        </section>
      ) : null}

      {person && !person.suspended ? (
        <ReasonForm
          action={takeStep.bind(null, { step: 'suspend', personId: person.id }, reportIds)}
          label="Suspend person"
          confirm={SUSPEND_CONFIRM}
        />
      ) : null}
      {about && !banned ? (
        <ReasonForm
          action={takeStep.bind(null, { step: 'ban', personId: about }, reportIds)}
          label="Ban person"
          confirm={BAN_CONFIRM}
          hint="A note for the team. The person does not read it."
        />
      ) : null}
      <div className="form-actions">
        <RowAction action={dismissPeopleReports.bind(null, reportIds)} label="Dismiss" />
      </div>
    </article>
  );
}

export default async function PeopleReportsPage() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: banData }] = await Promise.all([
    supabase.rpc('team_people_reports'),
    supabase.rpc('team_bans'),
  ]);
  const reports = data as unknown as PeopleReports | null;
  const bans = banData as unknown as BannedPerson[] | null;

  const links: Links = new Map();
  const paths = photoPaths(reports?.open ?? []);
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage
      .from('person-photos')
      .createSignedUrls(paths, PHOTO_LINK_SECONDS);
    for (const link of signed ?? []) {
      if (link.path && link.signedUrl) links.set(link.path, link.signedUrl);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>People reports</h1>
          <p className="muted">
            Reports about a person, a photo, a hangout, a message or a payment are answered within
            24 hours, and those about a community or an event within 3 days. Late ones are first,
            then those from somebody who feels unsafe.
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
            reports.open.map((item) =>
              item.kind === 'community' || item.kind === 'event' ? (
                <CommunityReportCard key={`${item.kind} ${item.thing}`} item={item} />
              ) : (
                <ReportCard
                  key={`${item.kind} ${item.thing}`}
                  item={item}
                  links={links}
                  bans={bans}
                />
              ),
            )
          )}
          <section className="card">
            <h2>Suspended</h2>
            {reports.suspended.length === 0 ? (
              <p className="empty">Nobody is suspended.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Person</th>
                      <th scope="col">Reason</th>
                      <th scope="col">Suspended by</th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.suspended.map((row) => (
                      <tr key={row.person_id}>
                        <td data-label="Person">{row.name}</td>
                        <td data-label="Reason">{row.reason}</td>
                        <td data-label="Suspended by">
                          {row.by ?? 'Name not known'}
                          <p className="muted small">{formatDate(row.since)}</p>
                        </td>
                        <td className="actions">
                          <RowAction
                            action={liftSuspension.bind(null, row.person_id)}
                            label="Lift suspension"
                            confirm={`Lift the suspension of ${row.name}? They are told.`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="card">
            <h2>Banned</h2>
            {!bans ? (
              <p className="error" role="alert">
                Could not load the bans. Reload the page to try again.
              </p>
            ) : bans.length === 0 ? (
              <p className="empty">Nobody is banned.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Person</th>
                      <th scope="col">Reason</th>
                      <th scope="col">Banned by</th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bans.map((row) => (
                      <tr key={row.person_id}>
                        <td data-label="Person">
                          {row.name}
                          {row.deleted ? (
                            <p className="muted small">Deleted their account</p>
                          ) : null}
                        </td>
                        <td data-label="Reason">{row.reason}</td>
                        <td data-label="Banned by">
                          {row.by ?? 'Name not known'}
                          <p className="muted small">{formatDate(row.since)}</p>
                        </td>
                        <td className="actions">
                          <RowAction
                            action={liftBan.bind(null, row.person_id)}
                            label="Lift ban"
                            confirm={`Lift the ban of ${row.name}? They can sign in again. They are not told.`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
                        <th scope="col">About</th>
                        <th scope="col">Report</th>
                        <th scope="col">Answer</th>
                        <th scope="col">Answered by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.answered.map((report) => (
                        <tr key={report.id}>
                          <td data-label="About">{report.name}</td>
                          <td data-label="Report">
                            {REPORT_KINDS[report.kind]}: {report.reason}
                          </td>
                          <td data-label="Answer">
                            {PEOPLE_ANSWERS[report.status]}
                            {report.note ? <p className="muted small">{report.note}</p> : null}
                          </td>
                          <td data-label="Answered by">
                            {report.answered_by ?? 'Name not known'}
                            <p className="muted small">{formatDateTime(report.answered_at)}</p>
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
