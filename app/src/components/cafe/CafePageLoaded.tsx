// A café's full page with what its buttons do, wherever it is opened: on the map, where it is the last of the
// three that the café's surface goes through, or as a page of its own from a list or a link.
import { useIsFocused, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Linking } from 'react-native';

import { useFriendsAtCafes, type CafePage, type Loaded } from '../../data';
import { useTurnOnLocation } from '../../lib/askLocation';
import { useAuthIfAny } from '../../lib/auth';
import { atCafe } from '../../lib/beingHere';
import { hasCard, isHere } from '../../lib/cafe';
import { useFirstVersion } from '../../lib/firstVersion';
import { openShare } from '../../lib/overTheApp';
import { useTeamMessage } from '../account/parts';
import { useBeingHere } from '../checkIn/useBeingHere';
import { SavedLine } from '../states';
import { CafePageView } from './CafePageView';
import { useCafeActions } from './useCafeActions';

/**
 * Somebody new may have "Verify it's you" over this page by the time their check-in is made: it stays, and
 * the map comes after it.
 */
function OnceInFront({ go }: { go: () => void }) {
  const inFront = useIsFocused();
  useEffect(() => {
    if (inFront) go();
  }, [inFront, go]);
  return null;
}

export function CafePageLoaded({
  page,
  loaded,
  at,
  then,
  onBack,
  onAsked,
  waits,
  brief,
  away,
  scroller,
}: {
  page: CafePage;
  /** Whether it is a kept copy, and from when. */
  loaded: Loaded<unknown>;
  at?: string;
  then?: string;
  onBack: () => void;
  /** They checked in, and friends may be told: that is asked on the café's sheet, over the map. */
  onAsked: () => void;
} & Pick<ComponentProps<typeof CafePageView>, 'waits' | 'brief' | 'away' | 'scroller'>) {
  const router = useRouter();
  const signedIn = useAuthIfAny()?.status === 'signedIn';
  const turnOn = useTurnOnLocation();
  const { cafe } = page;
  const { phone } = page.details;
  const actions = useCafeActions(cafe);
  // The number of 7.10, and its switch: no button without it, in the first version too.
  const { message, toast } = useTeamMessage();
  const help = !useFirstVersion();

  const here = useBeingHere();
  const friends = useFriendsAtCafes();
  const { checkIn } = here;
  const [toMap, setToMap] = useState(false);
  const onCheckIn = useCallback(async () => {
    const made = await checkIn(cafe);
    if (made?.share === null) setToMap(true);
  }, [checkIn, cafe]);
  const asked = useRef(onAsked);
  useEffect(() => {
    asked.current = onAsked;
  });
  const goToMap = useCallback(() => {
    setToMap(false);
    asked.current();
  }, []);

  // Back from sign-in: what was tapped goes on, once. A check-in only while they are still there.
  const goOn = useRef(then);
  const near = isHere(page.position, cafe);
  const { onAsk, onPlan } = actions;
  useEffect(() => {
    if (!goOn.current || !signedIn) return;
    const next = goOn.current;
    goOn.current = undefined;
    router.setParams({ then: undefined });
    if (next === 'plan') onPlan();
    else if (next === 'checkIn' && near) void onCheckIn();
    else if (next === 'ask' && !hasCard(cafe)) onAsk();
  }, [signedIn, router, cafe, near, onAsk, onPlan, onCheckIn]);

  return (
    <>
      {toMap ? <OnceInFront go={goToMap} /> : null}
      <CafePageView
        page={page}
        cafeActions={actions}
        at={atCafe(cafe.id, here.mine, friends)}
        here={here}
        onCheckIn={() => void onCheckIn()}
        startAt={at === 'rating' ? 'rating' : undefined}
        waits={waits}
        brief={brief}
        away={away}
        scroller={scroller}
        saved={<SavedLine loaded={loaded} what="this page" />}
        onBack={onBack}
        onShare={() =>
          void openShare({ message: `${cafe.name}, ${page.details.address}. On Commotion.` })
        }
        // A café that gave no number has no Call button.
        onCall={phone ? () => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`) : undefined}
        onReviews={() =>
          router.push({
            pathname: '/explore/reviews/[id]',
            params: { id: cafe.id },
          } as unknown as Href)
        }
        onWriteReview={() =>
          router.push({
            pathname: '/write-review/[id]',
            params: { id: cafe.id },
          } as unknown as Href)
        }
        onTicket={(eventId) =>
          router.push({
            pathname: '/communities/ticket/[id]',
            params: { id: eventId },
          } as unknown as Href)
        }
        onEvent={(eventId) =>
          router.push({
            pathname: '/communities/event/[id]',
            params: { id: eventId },
          } as unknown as Href)
        }
        onTurnOnLocation={turnOn}
        onIsYours={help ? message : null}
      />
      {actions.sheets}
      {toast}
    </>
  );
}
