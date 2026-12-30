// Post an event (13.5, 13.14), then "It's on" (13.16) or "Sent to Juniper" (13.17). `from` fills all of it
// in but the café, from an event the café said no to or did not answer (13.6); `title`, `description` and
// the others fill those in, as the boards draw it, and `posted` opens on what comes after.
import { uuid } from 'expo';
import { useMemo, useRef, useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { EventPostedView, type PostedEvent } from '../../../components/organiser/EventPostedView';
import {
  PostEventView,
  type PostDraft,
  type Posting,
} from '../../../components/organiser/PostEventView';
import { postRefusal } from '../../../components/organiser/postRefusal';
import { shareEvent } from '../../../components/organiser/shareEvent';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { PostEventOutline } from '../../../components/outlines/organiser';
import {
  communitiesData,
  useCommunityPage,
  useCommunityPushes,
  useEventPayments,
  useMayCharge,
  useVerification,
  type MapCafe,
  type OrganiserEvent,
  type OrganiserView,
} from '../../../data';
import { noInternet } from '../../../lib/connection';
import { needsVerification, useVerifyGate } from '../../../lib/verify/gate';

const NOWHERE: string[] = [];
// An answer can get lost after the event went out, so it never says that nothing did: another tap gives
// that same event.
const KEPT = 'That did not go through. What you wrote is kept. Try again.';
const KEPT_OFFLINE = 'No internet. What you wrote is kept. Try again when you are back online.';

export default function PostEventScreen() {
  const { view, loaded, now, params, communityId, go, swap, back } = useOrganiserRoute<{
    from?: string;
    title?: string;
    description?: string;
    note?: string;
    cafe?: string;
    startsAt?: string;
    endsAt?: string;
    places?: string;
    walkIns?: string;
    open?: string;
    posted?: string;
  }>();
  const page = useCommunityPage(communityId);
  const mine = useVerification();
  const may = useMayCharge();
  // Of an event asked again for: its price goes with it.
  const before = useEventPayments(params.from);
  const pushes = useCommunityPushes();
  const verify = useVerifyGate();
  // One for each opened form: sending again after a lost answer gives the same event.
  const [id] = useState(() => uuid.v4());
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<PostedEvent | null>(null);
  // Once the form is open nothing takes it away but not being a host any more: what is typed would go too.
  const [opened, setOpened] = useState<OrganiserView | null>(null);

  const meetsAt = page.status === 'ready' ? page.data?.meetsAt : undefined;
  const theirs = useMemo(() => meetsAt?.map((m) => m.cafe.id) ?? NOWHERE, [meetsAt]);
  const from = view?.events.find((e) => e.id === params.from) ?? null;
  const priceWaits = Boolean(from?.price) && before.status !== 'ready';
  if (!opened && view && page.status !== 'loading' && !priceWaits) setOpened(view);

  const shown = view ?? (loaded.status === 'ready' ? null : opened);
  const example = view?.events.find((e) => e.id === params.posted);
  const posted = sent ?? (example ? postedOf(example) : null);
  if (posted && shown) {
    return (
      <EventPostedView
        event={posted}
        community={shown.community}
        now={now}
        pushes={pushes}
        onClose={() => back()}
        onShare={() =>
          shareEvent(
            posted,
            shown.community,
            shown.cafes.find((c) => c.id === posted.cafe.id)?.city ?? '',
            shown.inviteLink,
          )
        }
        onPage={() => go('/communities/event/[id]', { id: posted.id })}
        onEvents={() => swap('/organiser/[communityId]')}
      />
    );
  }
  if (!shown || !opened) {
    return (
      <PageMessage
        testID="post-event"
        title="Your events"
        outline={<PostEventOutline />}
        status={
          loaded.status !== 'ready'
            ? loaded.status
            : view && priceWaits && before.status === 'error'
              ? 'error'
              : view
                ? 'loading'
                : 'ready'
        }
        missing={NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }

  const post = async (input: Posting, cafe: MapCafe) => {
    // A second tap while the first is on its way.
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(null);
    try {
      const result = await communitiesData().post({ ...input, id });
      if (needsVerification(result)) return verify.open(() => void post(input, cafe));
      if (!result.ok) return setError(postRefusal(result.reason, cafe.name));
      setSent({
        id: result.eventIds[0]!,
        title: input.title,
        startsAt: new Date(input.startsAt).toISOString(),
        endsAt: new Date(input.endsAt).toISOString(),
        cafe,
        live: result.live,
        answerBy: result.answerBy,
        repeat: input.repeat,
        count: result.eventIds.length,
      });
    } catch {
      setError(noInternet() ? KEPT_OFFLINE : KEPT);
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const check = mine.status === 'ready' ? mine.data : null;
  return (
    <PostEventView
      view={shown}
      theirCafes={theirs}
      now={now}
      draft={{
        title: params.title,
        description: params.description,
        note: params.note,
        cafeId: params.cafe,
        startsAt: params.startsAt ? Number(params.startsAt) : undefined,
        endsAt: params.endsAt ? Number(params.endsAt) : undefined,
        capacity: params.places ? Number(params.places) : undefined,
        walkIns: params.walkIns === undefined ? undefined : params.walkIns === '1',
        from,
        price: before.status === 'ready' ? (before.data?.terms ?? null) : null,
        open: params.open as PostDraft['open'],
      }}
      women={check?.verified === true && check.saysWoman === true}
      mayCharge={may.status === 'ready' && may.data}
      sending={sending || verify.checking}
      error={error ?? verify.error}
      onBack={() => back()}
      // Verified first, and then it goes out as it was written: the form stays open underneath.
      onSend={(input, cafe) => {
        setError(null);
        void verify.run(() => void post(input, cafe));
      }}
    />
  );
}

/** What the boards show after posting, from an event that is there. */
const postedOf = (event: OrganiserEvent): PostedEvent => ({
  id: event.id,
  title: event.title,
  startsAt: event.startsAt,
  endsAt: event.endsAt,
  cafe: event.cafe,
  live: !event.asked,
  answerBy: event.answerBy,
  repeat: 'none',
  count: 1,
});
