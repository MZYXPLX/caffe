import type { Metadata } from 'next';
import Link from 'next/link';

import { requireReviewer } from '@/lib/auth';
import { dbErrorMessage } from '@/lib/dbErrors';
import { formatDate, formatDateTime } from '@/lib/format';
import type { AdminSupabase } from '@/lib/supabase/server';
import {
  answeredBy,
  changeLabel,
  EARLIER_STATES,
  PICTURE_BUCKET,
  PICTURE_LINK_SECONDS,
  turnsLabel,
  VIDEO_LINK_SECONDS,
  waitedFor,
  type EarlierRequest,
  type VerificationChange,
  type VerificationRequest,
  type VideoView,
} from '@/lib/verification';

import { decide } from '../actions';
import { ApproveForm, DeclineForm } from './DecisionForms';
import { VideoPlayer } from './VideoPlayer';

export const metadata: Metadata = { title: 'Verify a person · Commotion admin' };

/** Writes down who looks, and only then storage gives a link. Null when there is none to give. */
async function videoLink(supabase: AdminSupabase, id: string): Promise<string | null> {
  const { data } = await supabase.rpc('open_verification_video', { p_try_id: id });
  const file = data as unknown as { bucket: string; path: string } | null;
  if (!file) return null;
  const { data: link } = await supabase.storage
    .from(file.bucket)
    .createSignedUrl(file.path, VIDEO_LINK_SECONDS);
  return link?.signedUrl ?? null;
}

function Picture({ url, alt }: { url: string | undefined; alt: string }) {
  // A link that lasts ten minutes, to a private file: nothing for the image service to resize.
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} /> : <p className="missing">The picture is missing.</p>;
}

function Views({ views }: { views: VideoView[] }) {
  if (views.length === 0) return null;
  return (
    <p className="muted small">
      Video seen by{' '}
      {views
        .map((view) => `${view.by ?? 'a former reviewer'}, ${formatDateTime(view.at)}`)
        .join('; ')}
      .
    </p>
  );
}

function Earlier({
  requests,
  changes,
}: {
  requests: EarlierRequest[];
  changes: VerificationChange[];
}) {
  return (
    <section className="card">
      <div>
        <h2>Earlier requests</h2>
        <p className="muted small">Their videos are deleted.</p>
      </div>
      {requests.length === 0 ? (
        <p className="empty">This is the first.</p>
      ) : (
        <ul className="report-list">
          {requests.map((item) => (
            <li key={item.id}>
              <p>
                {EARLIER_STATES[item.state]}
                {item.reason ? `: ${item.reason}` : ''}
              </p>
              {item.note ? <p>Note: {item.note}</p> : null}
              <p className="muted small">
                Sent {formatDateTime(item.sent_at)}, answered {formatDateTime(item.decided_at)} by{' '}
                {answeredBy(item.decided_by, item.own)}. {turnsLabel(item.turns)}. Said they are{' '}
                {item.says_woman ? 'a woman' : 'not a woman'}
                {item.woman === null || item.woman === item.says_woman
                  ? ''
                  : `, corrected to ${item.woman ? 'a woman' : 'not a woman'}`}
                .
              </p>
              <Views views={item.views} />
            </li>
          ))}
        </ul>
      )}
      {changes.map((change) => (
        <p key={change.at}>
          {formatDateTime(change.at)}. {changeLabel(change)}
        </p>
      ))}
    </section>
  );
}

export default async function VerifyPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireReviewer();
  const { id } = await params;
  const { data, error } = await supabase.rpc('verification_request', { p_try_id: id });
  const request = data as unknown as VerificationRequest | null;

  const back = (
    <p className="crumb">
      <Link href="/verification">Verification</Link>
    </p>
  );
  if (error || !request) {
    return (
      <div className="card">
        {back}
        <p className="error" role="alert">
          {dbErrorMessage(error)}
        </p>
      </div>
    );
  }

  const paths = [request.picture.path, request.picture.small, request.picture_in_use].filter(
    (path) => path != null,
  );
  const [video, pictures] = await Promise.all([
    request.video.there ? videoLink(supabase, id) : null,
    supabase.storage.from(PICTURE_BUCKET).createSignedUrls(paths, PICTURE_LINK_SECONDS),
  ]);
  const urlOf = (path: string) =>
    pictures.data?.find((link) => link.path === path && link.signedUrl)?.signedUrl ?? undefined;
  const { name } = request.person;
  const complete = request.video.there && request.picture.there;

  return (
    <>
      <div className="page-head">
        <div>
          {back}
          <h1>{name}</h1>
          <p className="muted">
            Waiting for {waitedFor(request.sent_at)}. On Commotion since{' '}
            {formatDate(request.person.since)}.
          </p>
        </div>
        <div className="row-actions">
          {request.picture_in_use ? <span className="chip">New picture</span> : null}
          {request.person.suspended ? <span className="chip paused">Suspended</span> : null}
        </div>
      </div>

      <section className="card">
        <div className="verify-row">
          <figure>
            <Picture url={urlOf(request.picture.path)} alt={`Picture ${name} sent`} />
            <figcaption>The picture</figcaption>
            {/* Their phone makes this copy, so it is looked at too: it has to be the same picture. */}
            {request.picture.small ? (
              <div className="small-copy">
                <Picture
                  url={urlOf(request.picture.small)}
                  alt={`Small copy of the picture ${name} sent`}
                />
                <span>How others see it in lists. It has to be the same picture.</span>
              </div>
            ) : null}
          </figure>
          <figure>
            {request.video.there ? (
              <VideoPlayer src={video} />
            ) : (
              <p className="missing">
                The video is missing. Decline the request, so that they can record another.
              </p>
            )}
            <figcaption>The video, {request.seconds} seconds long</figcaption>
          </figure>
          {request.picture_in_use ? (
            <figure>
              <Picture url={urlOf(request.picture_in_use)} alt={`Picture of ${name} in use now`} />
              <figcaption>In use now</figcaption>
            </figure>
          ) : null}
        </div>
        <div>
          <h2>The turns that were asked</h2>
          <p>{turnsLabel(request.turns)}</p>
          <p className="muted small">
            Their own left and right: their left is on the right side of the video.
          </p>
        </div>
        <Views views={request.views} />
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Approve</h2>
          {complete ? (
            <ApproveForm action={decide.bind(null, id, 'approve')} saysWoman={request.says_woman} />
          ) : (
            <p className="muted">Without a video and a picture there is nothing to approve.</p>
          )}
        </section>
        <section className="card">
          <h2>Decline</h2>
          <DeclineForm action={decide.bind(null, id, 'decline')} reasons={request.reasons} />
        </section>
      </div>

      <Earlier requests={request.earlier} changes={request.changes} />
    </>
  );
}
