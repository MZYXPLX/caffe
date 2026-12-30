// "Verify it's you", in every state. These screens are not on the design sheet, so their numbers start
// with V. Ayesha is on the phone, and has not been checked unless the board says so.
import type { CameraScene } from '../../types/verification';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { currentWorld } from '../store';
import type { SimVerification } from '../types';
import { setCameraScene, setMyVerification } from '../verificationSource';
import { board, fresh, type BoardRoute, type BoardSection } from './kit';

const at =
  (params: Record<string, string> = {}) =>
  (): BoardRoute => ({
    pathname: '/verify',
    params: { at: fresh(), ...params },
  });
const profile = (): BoardRoute => ({ pathname: '/profile', params: { at: fresh() } });

const stands =
  (change: Partial<SimVerification> = {}, scene: CameraScene = 'well') =>
  async () => {
    await setMyVerification(change);
    await setCameraScene(scene);
  };
const now = () => worldNow(currentWorld()!);
const DECLINED = { text: 'Your face is not clear in the video', note: 'Try again by a window.' };
const VERIFIED: Partial<SimVerification> = { state: 'approved', verified: true, saysWoman: true };
/** The video step, recording by itself where `go` is set. */
const video = (go = false) => at({ step: 'video', ...(go ? { go: 'yes' } : {}) });

export const VERIFY_SECTIONS: BoardSection[] = [
  {
    title: 'Verify it\u2019s you',
    note: 'Not on the design sheet. The camera is a drawn face; "The phone\u2019s own", under The world, films you instead.',
    boards: [
      board('V1 The offer', stands(), at()),
      board('V2 The picture', stands(), at({ step: 'picture' })),
      board('V3 The picture in its square', stands(), at({ step: 'picture', go: 'yes' })),
      board('V4 The private question', stands(), at({ step: 'woman' })),
      board('V5 The video, ready', stands(), video()),
      board('V6 The video, turn by turn', stands(), video(true)),
      board('V7 The video, no face or poor light', stands({}, 'noFace'), video()),
      board('V8 The video, two faces', stands({}, 'twoFaces'), video()),
      board('V9 The video, the time runs out', stands({}, 'still'), video(true)),
      board('V10 The video, a call comes in', stands({}, 'call'), video(true)),
      board('V11 The video, camera not allowed', stands({}, 'refused'), video()),
      board('V12 The video, camera does not answer', stands({}, 'broken'), video()),
      board('V13 Look at it once', stands(), at({ step: 'look' })),
      board('V14 Sending', stands(), at({ step: 'send' })),
      board('V15 Sending, the connection breaks', stands({}, 'sendFails'), at({ step: 'send' })),
      board('V16 Waiting', stands({ state: 'waiting', saysWoman: true }), at()),
      board('V17 Verified', stands(VERIFIED), at()),
      board(
        'V18 Declined, with the reason',
        stands({ state: 'declined', declined: DECLINED }),
        at(),
      ),
      board(
        'V19 Declined, and the last try for today',
        async () =>
          stands({ state: 'declined', declined: DECLINED, sends: [now(), now(), now()] })(),
        at(),
      ),
      board(
        'V20 Too many tries',
        async () => stands({ starts: Array.from({ length: 10 }, now) })(),
        at(),
      ),
      board('V21 Suspended', stands({ suspended: true }), at()),
      board('V22 Change the picture', stands(VERIFIED), at({ why: 'picture' })),
      board('V23 New picture waiting', stands({ ...VERIFIED, state: 'waiting' }), at()),
      board(
        'V24 New picture declined',
        stands({ ...VERIFIED, state: 'declined', declined: DECLINED }),
        at(),
      ),
      board(
        'V25 No internet',
        async () => {
          await stands()();
          await setConnection('nothingSaved');
        },
        at(),
      ),
      board('V26 Settings, not verified', stands(), profile),
      board('V27 Settings, waiting', stands({ state: 'waiting' }), profile),
      board('V28 Settings, declined', stands({ state: 'declined', declined: DECLINED }), profile),
    ],
  },
];
