// A community's page just after the team approved it (13.13), for its organiser: that it is
// approved, what to do first, and where its events will show. A prompt goes when its thing is done.
import type { LucideIcon } from 'lucide-react-native';
import { Calendar, Check, ChevronRight, Image as ImageIcon, List } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CommunityPage } from '../../data';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Button, CommunityMark, Heading, Icon, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { ALL_COMMUNITIES, NextEventCard } from './CommunityPageView';
import { ScreenTop, SectionTitle } from './parts';
import type { FirstStep, FirstSteps } from './useFirstSteps';

export function FreshCommunityView({
  page,
  steps,
  invites,
  onBack,
  onShare,
  onEvent,
  onOrganiser,
}: {
  page: CommunityPage;
  steps: Partial<FirstSteps>;
  /** Whether there is an invite link to speak of. */
  invites: boolean;
  onBack: () => void;
  onShare: () => void;
  onEvent: (id: string) => void;
  onOrganiser: (tool: 'propose' | 'edit' | 'events') => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const large = useLargeText();
  const { community, members, nextEvent } = page;
  // Without a mark to add, About has no photos either.
  const photos = 'mark' in steps;
  const all: { step: FirstStep; icon: LucideIcon; title: string; line: string }[] = [
    {
      step: 'mark',
      icon: ImageIcon,
      title: 'Add your mark',
      line: 'People see your initials until you do.',
    },
    {
      step: 'about',
      icon: List,
      title: 'Write About',
      line: photos ? 'Up to 400 characters and 6 photos.' : 'Up to 400 characters.',
    },
    {
      step: 'event',
      icon: Calendar,
      title: 'Propose your first event',
      line: 'At a partner café. It answers within 48 hours.',
    },
  ];
  const left = all.filter(({ step }) => steps[step] === false);
  const states = Object.values(steps);

  return (
    <ScreenScroll
      testID="community-fresh"
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
    >
      <BlockTop />
      <ScreenTop onBack={onBack} backLabel={ALL_COMMUNITIES} onShare={onShare} />
      <View style={[styles.body, { paddingHorizontal: gutter }]}>
        <View style={large ? styles.headStack : styles.head}>
          <CommunityMark name={community.name} size="page" />
          <View style={large ? styles.names : [styles.names, styles.flex]}>
            <Heading level="cafeName" accessibilityRole="header">
              {community.name}
            </Heading>
            <Text variant="small">{community.kind}</Text>
            <View style={styles.chip} testID="organiser-chip">
              <Text variant="label" weight="semibold">
                Organiser
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.approved} accessible testID="community-approved">
          <Icon icon={Check} size="inline" />
          <View style={styles.flex}>
            <Text variant="small" weight="semibold">
              Your community is approved
            </Text>
            <Text variant="small" color="textMuted">
              People can find it in Discover from now on.
            </Text>
          </View>
        </View>

        <View>
          <View style={styles.titleRow}>
            <Heading level="section" style={styles.grow}>
              Get started
            </Heading>
            <Text variant="label" color="textMuted" tabular>
              {`${states.filter(Boolean).length} of ${states.length} done`}
            </Text>
          </View>
          <View style={styles.list}>
            {left.map(({ step, icon, title, line }, i) => (
              <PressableScale
                key={step}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${line}`}
                onPress={() => onOrganiser(step === 'event' ? 'propose' : 'edit')}
                style={[styles.row, i > 0 ? styles.divider : null]}
                testID={`first-${step}`}
              >
                <View style={styles.tile}>
                  <Icon icon={icon} size="small" />
                </View>
                <View style={styles.flex}>
                  <Text weight="semibold">{title}</Text>
                  <Text variant="label" color="textMuted">
                    {line}
                  </Text>
                </View>
                <Icon icon={ChevronRight} size="inline" color="textMuted" />
              </PressableScale>
            ))}
          </View>
        </View>

        <View>
          <SectionTitle>Upcoming events</SectionTitle>
          {nextEvent ? (
            <NextEventCard event={nextEvent} member onPress={() => onEvent(nextEvent.id)} />
          ) : (
            <View style={styles.card} testID="no-event">
              <Text variant="small" color="textMuted">
                No events yet. Your first one shows here once the café accepts it.
              </Text>
            </View>
          )}
        </View>
        {/* Not on the board: once one is proposed, the café's answer and who asks to join are here. */}
        {steps.event ? (
          <Button
            variant="secondary"
            label="Manage your events"
            onPress={() => onOrganiser('events')}
          />
        ) : null}

        <Text variant="small" color="textMuted">
          {[
            members === 1 ? '1 member, you.' : `${members} members.`,
            invites ? 'Share your invite link once the page is ready.' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        </Text>
      </View>
    </ScreenScroll>
  );
}

const TILE = 36;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: space[8] },
  body: { paddingTop: space[5], gap: space[5] },
  flex: { flex: 1, minWidth: 0 },
  grow: { flexGrow: 1, flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  headStack: { gap: space[4] },
  names: { gap: 2 },
  chip: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: space[1],
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  approved: {
    paddingHorizontal: 14,
    paddingVertical: space[3],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  titleRow: {
    marginBottom: space[3],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: space[3],
  },
  list: {
    paddingHorizontal: space[4],
    paddingVertical: space[1],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 72,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radii.iconTile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  card: { padding: space[4], borderRadius: radii.card, backgroundColor: colors.surface },
});
