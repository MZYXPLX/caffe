// Sending one try: the picture, the video, then the request. Trying again goes on from what did not
// arrive, and never sends a file twice. The server has the last word on whether the try still counts.
import type {
  Answer,
  MyVerification,
  Recording,
  VerificationSource,
  VerificationTry,
} from '../../data/types/verification';
import type { ReadyPhoto } from '../../data/types/people';
import { trace } from './trace';

export type Parcel = {
  attempt: VerificationTry;
  picture: ReadyPhoto;
  video: Recording;
  woman: boolean;
};
/** What has arrived, kept between tries. */
export type Arrived = { picture: boolean; video: boolean };

/** The picture is small: it takes this share of the bar. */
const PICTURE_SHARE = 0.1;

const within = (seconds: number, least: number, most: number) =>
  Math.round(Math.min(Math.max(seconds, least), most) * 10) / 10;

export async function sendParcel(
  source: VerificationSource,
  { attempt, picture, video, woman }: Parcel,
  arrived: Arrived,
  onProgress: (share: number) => void,
): Promise<Answer<MyVerification>> {
  // "Closed": storage takes nothing more for this try. Sending the request then says why, or that it
  // was sent already and only the answer was lost.
  if (!arrived.picture) {
    onProgress(0);
    trace(`Picture going, ${Math.round((picture.bytes?.length ?? 0) / 1024)} KB`);
    const done = await source.sendPicture(attempt, picture);
    trace(`Picture: ${done.ok ? 'arrived' : done.reason}`);
    if (!done.ok && done.reason !== 'closed') return done;
    arrived.picture = true;
  }
  onProgress(PICTURE_SHARE);
  if (!arrived.video) {
    trace('Video going');
    const done = await source.sendVideo(attempt, video, (share) =>
      onProgress(PICTURE_SHARE + share * (1 - PICTURE_SHARE)),
    );
    trace(`Video: ${done.ok ? 'arrived' : done.reason}`);
    if (!done.ok && done.reason !== 'closed') return done;
    arrived.video = true;
  }
  onProgress(1);
  const { minSeconds, maxSeconds } = attempt.video;
  const sent = await source.send(attempt, woman, within(video.seconds, minSeconds, maxSeconds));
  trace(`Request: ${sent.ok ? 'taken' : sent.reason}`);
  // The server has no such file after all: the next try sends it again.
  if (!sent.ok && sent.reason === 'no_picture') arrived.picture = false;
  if (!sent.ok && sent.reason === 'no_video') arrived.video = false;
  return sent;
}
