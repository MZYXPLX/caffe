// Sharing an order's punches with friends (D128): who, how many each, what it does to the payer's own
// card, then the button. What it does is asked of the source each time the choice or the card changes.
// A reward that goes away is said right before the button, on the way to it, and on the button itself.
import { Check, TriangleAlert, Users } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import {
  friendsData,
  type ShareAnswer,
  type ShareDone,
  type ShareOptions,
  type SharePreview,
} from '../../data';
import { failedText } from '../../lib/connection';
import {
  momentText,
  namesText,
  newRequestId,
  orderText,
  punchesText,
  refusedText,
  wishesOf,
} from '../../lib/friends';
import { haptics } from '../../lib/haptics';
import { borderWidth, colors, radii, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { RowsCard } from '../people/parts';
import { NoticeBox } from '../states';
import {
  Body,
  Button,
  EmptyState,
  Heading,
  Icon,
  PressableScale,
  PunchCups,
  RewardLine,
  Stepper,
  Text,
} from '../ui';
import { PersonCircle, WaysToAdd } from './parts';

/** Taps on the stepper come fast: the last one is asked about. */
export const PREVIEW_AFTER_MS = 250;

type Picked = Readonly<Record<string, number>>;

export function ShareView({
  options,
  now,
  startWith = {},
  onShared,
  onChanged,
}: {
  options: ShareOptions;
  now: Date;
  /** Boards: friends already picked. */
  startWith?: Picked;
  onShared: (done: ShareDone) => void;
  /** Something moved since this was read: read it again. */
  onChanged: () => void;
}) {
  const [picked, setPicked] = useState<Picked>(startWith);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  const wishes = wishesOf(picked, options);
  const chosen = wishes.reduce((sum, w) => sum + w.punches, 0);
  const left = options.canShare - chosen;
  const punchesFor = (id: string) => wishes.find((w) => w.personId === id)?.punches ?? 0;

  const pick = (id: string, punches: number) => {
    setError(null);
    setPicked((was) => ({ ...was, [id]: punches }));
  };

  const { plan, fresh } = usePreview(options, JSON.stringify(wishes), asked);
  const preview = plan?.ok ? plan.data : null;
  const noPlan = plan && !plan.ok ? plan.reason : null;
  const loses = preview?.loses ?? [];

  // One id for one yes: the same try again after a lost connection shares once.
  const request = useRef<{ what: string; id: string } | null>(null);
  const share = async () => {
    if (!preview || !fresh || sending) return;
    const ids = loses.map((r) => r.id);
    const what = JSON.stringify([wishes, ids]);
    if (request.current?.what !== what) request.current = { what, id: newRequestId() };
    setSending(true);
    setError(null);
    const answer = await friendsData()
      .share(options.visitId, wishes, ids, request.current.id)
      .catch(() => null);
    setSending(false);
    if (!answer) return setError(failedText('Could not share. Try again.'));
    if (answer.ok) {
      haptics.success();
      return onShared(answer.data);
    }
    haptics.warning();
    request.current = null;
    setError(refusedText(answer.reason));
    setAsked((n) => n + 1);
    onChanged();
  };

  if (options.canShare <= 0) {
    return (
      <>
        <EmptyState
          icon={Users}
          title="Nothing left to share"
          body="These punches were shared, went into a reward you used, or are more than 24 hours old. An order the barista undid cannot be shared either."
          testID="share-nothing"
        />
        <SharedSoFar options={options} />
      </>
    );
  }
  if (options.friends.length === 0) {
    return (
      <View style={styles.group} testID="share-no-friends">
        <EmptyState
          icon={Users}
          title="No friends yet"
          body={`Add a friend, then share. You have until ${momentText(options.until, now)}.`}
        />
        <WaysToAdd />
      </View>
    );
  }

  return (
    <>
      <View style={styles.words}>
        <Heading level="cafeName">{`Share punches from ${options.cafe.name}`}</Heading>
        <Body small color="textMuted" testID="share-order">
          {`${orderText(options, now)}. You can share ${punchesText(options.canShare)} until ${momentText(options.until, now)}.`}
        </Body>
      </View>
      <NoticeBox
        icon={Check}
        strong="Only punches move."
        text="The XP from this order stays with you."
        testID="share-xp"
      />
      <SharedSoFar options={options} />

      <View style={styles.group}>
        <View style={styles.head}>
          <Heading level="section">Who gets them</Heading>
          <Text variant="small" color="textMuted" tabular testID="share-left">
            {left === 0 ? 'None left' : `${left} left`}
          </Text>
        </View>
        <RowsCard>
          {options.friends.map((friend, i) => (
            <FriendChoice
              key={friend.id}
              friend={friend}
              first={i === 0}
              punches={punchesFor(friend.id)}
              most={punchesFor(friend.id) + left}
              disabled={sending}
              onPick={(punches) => pick(friend.id, punches)}
            />
          ))}
        </RowsCard>
      </View>

      {chosen > 0 ? (
        <View style={styles.group} testID="share-preview">
          <Heading level="section">Your card after</Heading>
          {preview ? (
            <CardAfter card={preview.card} />
          ) : noPlan ? (
            <ErrorLine
              text={
                noPlan === 'no_answer'
                  ? failedText('Could not check your card. Try again.')
                  : refusedText(noPlan)
              }
              testID="share-preview-error"
            />
          ) : (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite">
              Checking your card
            </Text>
          )}
          {noPlan ? (
            <Button
              variant="secondary"
              size="compact"
              label="Try again"
              onPress={() => {
                setAsked((n) => n + 1);
                onChanged();
              }}
              testID="share-preview-retry"
            />
          ) : null}
        </View>
      ) : null}
      {loses.length > 0 ? <RewardGoes items={loses.map((r) => r.item)} /> : null}

      {error ? <ErrorLine text={error} testID="share-error" /> : null}
      <View style={styles.confirm}>
        <Button
          label={buttonLabel(chosen, loses.length, sending)}
          disabled={!preview || !fresh || sending}
          onPress={() => void share()}
          testID="share-confirm"
        />
        <Text variant="label" color="textMuted" style={styles.centred}>
          Once shared, you cannot take punches back.
        </Text>
      </View>
    </>
  );
}

function buttonLabel(chosen: number, loses: number, sending: boolean): string {
  if (sending) return 'Sharing';
  if (chosen === 0) return 'Choose a friend';
  const share = `Share ${punchesText(chosen)}`;
  if (loses === 0) return share;
  return `${share} and lose ${loses === 1 ? 'the reward' : `${loses} rewards`}`;
}

type Plan = ShareAnswer<SharePreview> | { ok: false; reason: 'no_answer' };

/**
 * What the choice does. While a new answer is on its way the last one stays on screen, so the page does
 * not jump at every tap; it is not `fresh` then, and nothing can be confirmed on it.
 */
function usePreview(
  options: ShareOptions,
  wishes: string,
  asked: number,
): { plan: Plan | null; fresh: boolean } {
  const [answer, setAnswer] = useState<{
    options: ShareOptions;
    wishes: string;
    asked: number;
    plan: Plan;
  } | null>(null);
  useEffect(() => {
    if (wishes === '[]') return;
    let active = true;
    const show = (plan: Plan) => active && setAnswer({ options, wishes, asked, plan });
    const timer = setTimeout(() => {
      friendsData()
        .preview(options.visitId, JSON.parse(wishes))
        .then(show, () => show({ ok: false, reason: 'no_answer' }));
    }, PREVIEW_AFTER_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [options, wishes, asked]);
  const fresh =
    answer !== null &&
    answer.options === options &&
    answer.wishes === wishes &&
    answer.asked === asked;
  return { plan: wishes === '[]' ? null : (answer?.plan ?? null), fresh };
}

/** One friend: a tap picks them for one punch, and the stepper gives more. */
function FriendChoice({
  friend,
  first,
  punches,
  most,
  disabled,
  onPick,
}: {
  friend: ShareOptions['friends'][number];
  first: boolean;
  punches: number;
  /** What they could get: theirs, and what is left. */
  most: number;
  disabled: boolean;
  onPick: (punches: number) => void;
}) {
  const on = punches > 0;
  const none = !friend.canReceive || (!on && most === 0);
  const why = !friend.canReceive
    ? "Can't get punches from this café"
    : on
      ? punchesText(punches)
      : null;
  return (
    <View style={first ? null : styles.divider}>
      <PressableScale
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled: none || disabled }}
        accessibilityLabel={why ? `${friend.name}, ${why}` : friend.name}
        disabled={none || disabled}
        onPress={() => onPick(on ? 0 : 1)}
        style={[styles.friend, none ? styles.faint : null]}
        testID={`share-to-${friend.id}`}
      >
        <PersonCircle person={friend} />
        <View style={styles.flex}>
          <Text weight="semibold">{friend.name}</Text>
          {why ? (
            <Text variant="label" color={on ? 'pink' : 'textMuted'} tabular>
              {why}
            </Text>
          ) : null}
        </View>
        {friend.canReceive ? (
          <View style={[styles.box, on ? styles.boxOn : null]}>
            {on ? <Icon icon={Check} size="inline" color="bg" /> : null}
          </View>
        ) : null}
      </PressableScale>
      {on && most > 1 ? (
        <View style={styles.stepper}>
          <Stepper
            value={punches}
            min={1}
            max={most}
            onChange={(n) => onPick(n)}
            label={`Punches for ${friend.name}`}
            decreaseLabel="One fewer punch"
            increaseLabel="One more punch"
            testID={`share-count-${friend.id}`}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The payer's own card once the punches have left it. */
export function CardAfter({ card }: { card: SharePreview['card'] }) {
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`Your card would have ${card.punches} of ${card.slots} punches`}
      testID="share-card"
    >
      <Text variant="small" weight="semibold" color="pink" tabular testID="share-card-count">
        {`${card.punches} of ${card.slots}`}
      </Text>
      <PunchCups have={card.punches} total={card.slots} cols={6} tile={52} />
      <RewardLine punches={card.punches} slots={card.slots} />
    </View>
  );
}

/** A full card opens again, and its reward is gone. The loudest thing on the screen. */
function RewardGoes({ items }: { items: string[] }) {
  const title = items.length === 1 ? 'You lose your reward' : `You lose ${items.length} rewards`;
  const what = items.length === 1 ? items[0]! : namesText(items);
  const line = `These punches filled a card. If you share them, that card opens again and ${what} is gone.`;
  useEffect(() => {
    haptics.warning();
    AccessibilityInfo.announceForAccessibility(`${title}. ${line}`);
  }, [title, line]);
  return (
    <View
      style={styles.goes}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={`${title}. ${line}`}
      testID="share-loses"
    >
      <Icon icon={TriangleAlert} color="danger" />
      <View style={styles.flex}>
        <Heading level="section" accessibilityRole="text" color="danger">
          {title}
        </Heading>
        <Text>{line}</Text>
      </View>
    </View>
  );
}

/** Who got some of this order before. */
function SharedSoFar({ options }: { options: ShareOptions }) {
  if (options.shares.length === 0) return null;
  const words = options.shares.map(
    (s) => `${punchesText(s.punches)} to ${s.person?.name ?? 'a friend'}`,
  );
  return (
    <Text variant="small" color="textMuted" testID="share-so-far">
      {`Shared already: ${namesText(words)}.`}
    </Text>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  centred: { textAlign: 'center' },
  words: { gap: space[2] },
  group: { gap: space[3] },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  friend: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  faint: { opacity: 0.6 },
  box: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: borderWidth.hairline,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { borderColor: colors.text, backgroundColor: colors.text },
  stepper: { paddingBottom: space[3], alignItems: 'flex-start' },
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  goes: {
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.danger,
    backgroundColor: colors.surface,
  },
  confirm: { gap: space[2] },
});
