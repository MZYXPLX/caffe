// An event's page: before (12.6, with the button's seven states, 12.7), on now (12.12), over
// (12.13) and cancelled. Who is going shows only people who chose to show their name; once it is
// over, only how many came. The name question (12.14) is the screen's, through `askName`.
import { Calendar, Check, MapPin, Users } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { EventPage } from '../../data';
import { clock } from '../../lib/dates';
import { borderWidth, circle, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { EventButton } from '../ui/EventButton';
import { Body, Button, CommunityMark, Heading, Icon, PressableScale, Sparkle, Text } from '../ui';
import { ErrorLine } from '../ErrorLine';
import { useLargeText } from '../ui/textScale';
import { EventScene } from './EventScene';
import { buttonLook, placesLine, whenLine } from './format';
import { LinkLine, ScreenTop } from './parts';

export type EventPageActions = {
  onClose: () => void;
  onShare: () => void;
  onCommunity: () => void;
  onCafe: () => void;
  /** Going, Cancel, Join waitlist, Leave waitlist or Request to join: the button's one action. */
  onButton: () => void;
  /** Check in or Walk in: the customer's code (9.1). */
  onCheckIn: () => void;
  /** Away from the café: Google Maps with the walk. */
  onRoute: () => void;
  /** See what is next: the community's page. */
  onNext: () => void;
  onShowName: () => void;
  onHelp: () => void;
  onReport: () => void;
};

export function EventPageView({
  page,
  busy = false,
  whole = true,
  waitlist = whole,
  error = null,
  ...act
}: {
  page: EventPage;
  busy?: boolean;
  /** False leaves out Report, the café's page and checking in (not built yet). */
  whole?: boolean;
  /** False where a full event has no waitlist. */
  waitlist?: boolean;
  /** Why the last tap on the button was refused. */
  error?: string | null;
} & EventPageActions) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const cafe = page.cafeDetails;
  const live = page.phase === 'upcoming' || page.phase === 'now';
  const cancelled = page.phase === 'cancelled' || page.cancelled !== null;
  const where =
    page.walkMinutes === null ? cafe.area : `${cafe.area} · ${page.walkMinutes} min walk`;
  const places = placesLine(page, whole, waitlist);
  const cafeRow = <InfoRow icon={MapPin} text={`${cafe.name}, ${where}`} divider />;

  return (
    <ScrollView
      testID="event-page"
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
    >
      <ScreenTop close onBack={act.onClose} onShare={act.onShare} />
      <View style={[styles.body, { paddingHorizontal: gutter }]}>
        <View style={styles.head}>
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={`${page.community.name}, ${page.community.kind}`}
            onPress={act.onCommunity}
            style={styles.community}
            testID="event-community"
          >
            <CommunityMark name={page.community.name} size="map" />
            <Text variant="small" style={styles.flex} numberOfLines={2}>
              <Text variant="small" weight="semibold">
                {page.community.name}
              </Text>
              <Text variant="small" color="textMuted">{` · ${page.community.kind}`}</Text>
            </Text>
          </PressableScale>
          <Heading level="headline" accessibilityRole="header">
            {page.title}
          </Heading>
        </View>

        <View style={styles.card}>
          <EventScene
            cafe={cafe}
            community={page.community.name}
            tone={cafe.punches !== null ? 'pink' : 'white'}
            width={width - gutter * 2}
          />
          <View style={styles.rows}>
            <InfoRow icon={Calendar} text={whenLine(page, true)} />
            {whole ? (
              <PressableScale
                accessibilityRole="link"
                accessibilityLabel={`${cafe.name}, ${where}`}
                onPress={act.onCafe}
                testID="event-cafe"
              >
                {cafeRow}
              </PressableScale>
            ) : (
              cafeRow
            )}
            {places ? <InfoRow icon={Users} text={places} divider /> : null}
          </View>
        </View>

        <Body>{page.description}</Body>

        {live && !cancelled && page.perk === 'double_punch' ? (
          <View style={styles.perk} testID="event-perk">
            <Sparkle size={20} />
            <Text variant="small" color="pink" style={styles.flex}>
              <Text variant="small" weight="semibold" color="pink">
                {`Double punch at ${cafe.name}. `}
              </Text>
              {`Each drink you order at this event adds 2 punches to your ${cafe.name} card.`}
            </Text>
          </View>
        ) : null}

        {live && !cancelled ? <WhoIsGoing page={page} onShowName={act.onShowName} /> : null}

        <Action page={page} busy={busy} whole={whole} waitlist={waitlist} {...act} />
        {page.cancelled?.reason ? (
          <Text variant="small" color="textMuted" testID="cancel-reason">
            {page.cancelled.reason}
          </Text>
        ) : null}
        {error ? <ErrorLine text={error} testID="event-error" /> : null}

        {whole ? (
          <LinkLine
            label="Report this event"
            onPress={act.onReport}
            centred
            testID="report-event"
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function InfoRow({
  icon,
  text,
  divider = false,
}: {
  icon: LucideIcon;
  text: string;
  divider?: boolean;
}) {
  return (
    <View style={[styles.infoRow, divider ? styles.divider : null]}>
      <Icon icon={icon} size="small" />
      <Text tabular style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

function WhoIsGoing({ page, onShowName }: { page: EventPage; onShowName: () => void }) {
  const large = useLargeText();
  const others = page.hiddenGoing;
  const line = page.shown.length
    ? others > 0
      ? `and ${others} ${others === 1 ? 'other' : 'others'} going`
      : 'going'
    : `${others} going`;
  return (
    <View style={styles.who} testID="who-is-going">
      <Heading level="section">Who is going</Heading>
      <View
        style={styles.faces}
        accessible
        accessibilityLabel={[...page.shown.map((p) => p.name), line].join(', ')}
      >
        {page.shown.slice(0, 5).map((p, i) => (
          <View key={p.id} style={[styles.face, i > 0 ? styles.faceOverlap : null]}>
            {/* Initials stay the size that fits their circle; the names are read out in full. */}
            <Text variant="label" weight="semibold" maxFontSizeMultiplier={1}>
              {p.initials}
            </Text>
          </View>
        ))}
        <Text
          variant="small"
          tabular
          style={[styles.flex, page.shown.length ? styles.facesLine : null]}
        >
          {line}
        </Text>
      </View>
      <View style={large ? styles.nameStack : styles.nameRow}>
        <Text variant="label" color="textMuted" style={large ? null : styles.flex}>
          Only people who chose to show their name appear here.
        </Text>
        {page.signedIn && !page.myNameShown ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Show my name"
            onPress={onShowName}
            style={styles.showName}
            testID="show-my-name"
          >
            <Text variant="small" weight="semibold">
              Show my name
            </Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

/** The button, and what is said around it, by where the event stands. */
function Action({
  page,
  busy,
  whole,
  waitlist,
  onButton,
  onCheckIn,
  onRoute,
  onNext,
  onHelp,
}: { page: EventPage; busy: boolean; whole: boolean; waitlist: boolean } & EventPageActions) {
  const look = buttonLook(page, whole, waitlist);
  const until = clock(new Date(page.endsAt));

  if (page.phase === 'now' && !look) {
    if (page.checkedIn) {
      return (
        <View style={styles.action}>
          <View style={styles.status} accessible accessibilityRole="text" testID="checked-in">
            <Icon icon={Check} size="inline" />
            <Text weight="semibold" style={styles.flex}>
              You are checked in
            </Text>
          </View>
          <Text variant="small" color="textMuted">
            {`On until ${until}. Being here counts once, from the barista's scan.`}
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.action}>
        <View style={styles.status} accessible accessibilityRole="text">
          <View style={styles.dot} />
          <Text weight="semibold" tabular style={styles.flex}>
            {`On now, until ${until}`}
          </Text>
        </View>
        {!whole ? null : page.walkIn ? (
          <>
            <Button
              label={page.near ? 'Walk in' : 'Route'}
              onPress={page.near ? onCheckIn : onRoute}
              testID="walk-in"
            />
            <Text variant="small" color="textMuted">
              {page.near
                ? 'There is room. The barista scans your code at the counter. You can come without a drink.'
                : 'There is room. Check in shows when you are at the café.'}
            </Text>
          </>
        ) : (
          <Text variant="small" color="textMuted">
            Every place is taken tonight.
          </Text>
        )}
      </View>
    );
  }

  if (!look) return null;

  // On now and going, away from the café: Route in place of Check in (12.12).
  if (look.kind === 'now' && !page.near) {
    return (
      <View style={styles.action} testID="event-button">
        <View style={styles.status} accessible accessibilityRole="text">
          <View style={styles.dot} />
          <Text weight="semibold" tabular style={styles.flex}>
            {`On now, until ${until}`}
          </Text>
        </View>
        <Button label="Route" onPress={onRoute} testID="route" />
        <Text variant="small" color="textMuted">
          Check in shows when you are at the café.
        </Text>
      </View>
    );
  }

  const press =
    look.kind === 'now' ? onCheckIn : look.kind === 'over' ? onNext : busy ? undefined : onButton;
  const codeNote = whole && (look.kind === 'open' || look.kind === 'going');

  return (
    <View style={styles.action}>
      {page.phase === 'over' && page.missed ? (
        <View style={styles.missed} testID="missed">
          <Text weight="semibold">We did not see you at the counter</Text>
          <Text variant="small" color="textMuted">
            {
              "Being there counts from the barista's scan. Nobody loses XP for not coming. If you were there, tell us."
            }
          </Text>
          <Button
            variant="quiet"
            size="compact"
            label="Get help"
            onPress={onHelp}
            testID="missed-help"
          />
        </View>
      ) : null}
      <EventButton state={look} onPress={press} testID="event-button" />
      {codeNote ? (
        <Text variant="small" color="textMuted" style={styles.centred}>
          At the event, show your check-in code to the barista.
        </Text>
      ) : null}
    </View>
  );
}

const FACE = 32;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingBottom: space[8],
  },
  body: {
    gap: space[6],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  centred: {
    textAlign: 'center',
  },
  head: {
    gap: space[3],
  },
  community: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  rows: {
    paddingHorizontal: space[4],
  },
  infoRow: {
    minHeight: tapTarget.regular + 2,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  perk: {
    padding: space[4],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  who: {
    gap: space[3],
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: circle(FACE),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  faceOverlap: {
    marginLeft: -4,
  },
  facesLine: {
    marginLeft: space[3],
  },
  nameStack: {
    alignItems: 'flex-start',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  showName: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
  action: {
    gap: space[3],
  },
  status: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: circle(10),
    backgroundColor: colors.text,
  },
  missed: {
    padding: space[4],
    gap: space[2],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
