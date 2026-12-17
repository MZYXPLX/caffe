// Component gallery: every M1 token and component in every state (M1 exit check).
// Dev and staging builds only.
// All names and numbers here are invented examples.
import { Redirect } from 'expo-router';
import {
  Coffee,
  MapPin,
  Search,
  Star,
  Ticket,
  Trash2,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Body,
  Button,
  Card,
  FilterChip,
  Heading,
  Icon,
  InnerBox,
  Label,
  PhoneField,
  pkMobileError,
  StatusChip,
  Text,
  TextField,
  TextScalePreviewContext,
  type ButtonVariant,
  type CafeStatus,
} from '../components/ui';
import {
  CheckInCodes,
  CommunityMarks,
  Cups,
  Navigation,
  PunchRows,
  SheetDemo,
  Steppers,
} from '../components/gallery/ComponentSections';
import { CafeIconBuildings, CafeIconStatuses } from '../components/gallery/CafeIconSections';
import { Section, StateLabel } from '../components/gallery/shared';
import {
  CafeListCards,
  Challenges,
  CodeFields,
  EmptyStates,
  EventButtons,
  Leaderboard,
  Notifications,
  Reviews,
  RulesAndRatings,
  StreetBackgrounds,
  Toasts,
  TopBars,
} from '../components/gallery/SharedPartSections';
import { Borders, Radii, Spacing } from '../components/gallery/TokenSections';
import { getAppEnv } from '../lib/appEnv';
import {
  colors,
  radii,
  screenGutter,
  space,
  typeScale,
  type ColorToken,
  type TypeVariant,
} from '../theme';

export default function GalleryScreen() {
  if (getAppEnv() === 'prod') return <Redirect href="/" />;
  return <Gallery />;
}

/** Web only: open /gallery?text=2 (or ?text=200) to start with the 200% text preview on. */
function initialTextScale(): number {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 1;
  const text = new URLSearchParams(window.location.search).get('text');
  return text === '2' || text === '200' ? 2 : 1;
}

function Gallery() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gutter = screenGutter(width);
  const [textScale, setTextScale] = useState(initialTextScale);

  return (
    <TextScalePreviewContext.Provider value={textScale}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: gutter,
            paddingTop: insets.top + space[6],
            paddingBottom: insets.bottom + space[10],
          },
        ]}
      >
        <View style={styles.intro}>
          <Heading>Component gallery</Heading>
          <Body color="textMuted">
            Dev and staging builds only. Every token and component in every state.
          </Body>
          {Platform.OS === 'web' ? (
            <View style={styles.chipRow}>
              <FilterChip
                label="Text 100%"
                selected={textScale === 1}
                onPress={() => setTextScale(1)}
              />
              <FilterChip
                label="Text 200%"
                selected={textScale === 2}
                onPress={() => setTextScale(2)}
              />
            </View>
          ) : null}
        </View>
        <Colours />
        <TypeScale />
        <Spacing />
        <Radii />
        <Borders />
        <Icons />
        <Buttons />
        <Chips />
        <Cards />
        <Inputs />
        <CodeFields />
        <Navigation />
        <SheetDemo />
        <PunchRows />
        <Cups />
        <CafeIconStatuses />
        <CafeIconBuildings />
        <CommunityMarks />
        <CheckInCodes />
        <Steppers />
        <TopBars />
        <Toasts />
        <RulesAndRatings />
        <CafeListCards />
        <Reviews />
        <Leaderboard />
        <Challenges />
        <Notifications />
        <EmptyStates />
        <EventButtons />
        <StreetBackgrounds />
      </ScrollView>
    </TextScalePreviewContext.Provider>
  );
}

// Colours ------------------------------------------------------------------------------------

export const SWATCHES: { token: ColorToken; use: string }[] = [
  { token: 'bg', use: 'Screens, map' },
  { token: 'mapTile', use: 'Map tiles' },
  { token: 'surface', use: 'Cards, sheets, tab bar' },
  { token: 'surfaceInner', use: 'Boxes in cards, inputs' },
  { token: 'line', use: 'Grid, input edges' },
  { token: 'text', use: 'Main text' },
  { token: 'textMuted', use: 'Secondary text' },
  { token: 'pink', use: 'Punch cards, rewards, check-in timer, route' },
  { token: 'coffee', use: 'Coffee in a full cup' },
  { token: 'white', use: 'Cafés, ratings, reviews' },
  { token: 'cyan', use: 'XP, leaderboard, challenges' },
  { token: 'action', use: 'Primary button, staff band' },
  { token: 'caution', use: 'Closing soon' },
  { token: 'cautionBg', use: 'Closing soon chip fill' },
  { token: 'danger', use: 'Errors, destructive' },
  { token: 'open', use: 'Kept for the old Open chip; board 3.1 draws Open plain' },
  { token: 'openBg', use: 'Kept with open' },
  { token: 'onAction', use: 'Text on action' },
  { token: 'onNeon', use: 'Text on neon fills' },
  { token: 'scrim', use: 'Behind staff dialogs' },
  { token: 'pressedOverlay', use: 'Over a pressed primary button' },
  { token: 'shadow', use: 'Sheet shadow, at 50%' },
  { token: 'qrLight', use: 'QR code tile' },
  { token: 'qrDark', use: 'QR code modules' },
];

function Colours() {
  return (
    <Section title="Colour">
      <View style={styles.swatchGrid}>
        {SWATCHES.map(({ token, use }) => (
          <View key={token} style={styles.swatch}>
            <View style={[styles.swatchChip, { backgroundColor: colors[token] }]} />
            <View style={styles.swatchText}>
              <Text variant="small" weight="semibold">
                {token}
              </Text>
              <Label color="textMuted" tabular>
                {`${colors[token]} · ${use}`}
              </Label>
            </View>
          </View>
        ))}
      </View>
    </Section>
  );
}

// Type ---------------------------------------------------------------------------------------

const TYPE_SAMPLES: { variant: TypeVariant; name: string; sample: string }[] = [
  { variant: 'headline', name: 'Headline', sample: 'Find your kind of coffee' },
  { variant: 'cafeName', name: 'Café name', sample: 'Grove Coffee' },
  { variant: 'section', name: 'Section title', sample: 'Your cards' },
  {
    variant: 'body',
    name: 'Body',
    sample: 'The flat white is consistent and the upstairs room stays quiet until about 9.',
  },
  { variant: 'small', name: 'Small', sample: '4 min walk · Open until 6 pm · 6-punch card' },
  { variant: 'label', name: 'Label', sample: 'Open now · My cards · Events' },
  { variant: 'tab', name: 'Tab label', sample: 'Home · Explore · Communities · Wallet' },
  { variant: 'topBar', name: 'Top bar title', sample: 'Leaderboard' },
  { variant: 'stepper', name: 'Stepper and map label', sample: 'Grove Coffee · 3' },
  { variant: 'code', name: 'Code and initials', sample: '4821 · AR' },
];

function TypeScale() {
  return (
    <Section
      title="Type"
      note="Lora 500 for headings. Atkinson Hyperlegible Next for everything else."
    >
      <Card>
        {TYPE_SAMPLES.map(({ variant, name, sample }) => (
          <View key={variant} style={styles.typeRow}>
            <StateLabel>{`${name} · ${typeScale[variant].fontSize}/${typeScale[variant].lineHeight}`}</StateLabel>
            <Text variant={variant} tabular={variant === 'code'}>
              {sample}
            </Text>
          </View>
        ))}
        <View style={styles.typeRow}>
          <StateLabel>Body semibold and bold</StateLabel>
          <Text weight="semibold">Names in rows and button labels</Text>
        </View>
        <View style={styles.typeRow}>
          <StateLabel>Tabular figures</StateLabel>
          <Text tabular>2,480 XP · 0:18 · 4821 · Rs 650</Text>
        </View>
      </Card>
    </Section>
  );
}

// Icons --------------------------------------------------------------------------------------

const ICONS: { icon: LucideIcon; color: ColorToken; name: string }[] = [
  { icon: Ticket, color: 'pink', name: 'Punch card' },
  { icon: Coffee, color: 'white', name: 'Café' },
  { icon: Star, color: 'white', name: 'Rating' },
  { icon: Trophy, color: 'cyan', name: 'Leaderboard' },
  { icon: Users, color: 'text', name: 'Community' },
  { icon: MapPin, color: 'text', name: 'Location' },
  { icon: Search, color: 'textMuted', name: 'Search' },
  { icon: Trash2, color: 'danger', name: 'Delete' },
];

function Icons() {
  return (
    <Section title="Icons" note="Lucide outline, 1.5px stroke. 24 standalone, 20 inline.">
      <View style={styles.iconGrid}>
        {ICONS.map(({ icon, color, name }) => (
          <View key={name} style={styles.iconCell}>
            <Icon icon={icon} color={color} accessibilityLabel={name} />
            <Label color="textMuted">{name}</Label>
          </View>
        ))}
      </View>
    </Section>
  );
}

// Buttons ------------------------------------------------------------------------------------

const BUTTONS: { variant: ButtonVariant; label: string; disabledLabel?: string }[] = [
  { variant: 'primary', label: 'Check in at Grove', disabledLabel: 'Check in opens at 7:30 am' },
  { variant: 'secondary', label: 'See all 128 reviews' },
  { variant: 'quiet', label: 'Explore cafés nearby' },
  { variant: 'destructive', label: 'Delete my data' },
];

const VARIANT_NAMES: Record<ButtonVariant, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  quiet: 'Quiet',
  destructive: 'Destructive',
};

function Buttons() {
  return (
    <Section
      title="Buttons"
      note="Height 56, 48 for quiet buttons and secondary actions in lists, 64 in staff mode. Radius 16. One primary per screen."
    >
      {BUTTONS.map(({ variant, label, disabledLabel }) => {
        const icon = variant === 'destructive' ? Trash2 : undefined;
        return (
          <View key={variant} style={styles.group}>
            <Text variant="small" weight="semibold">
              {VARIANT_NAMES[variant]}
            </Text>
            <StateLabel>Default</StateLabel>
            <Button variant={variant} label={label} icon={icon} />
            <StateLabel>Pressed</StateLabel>
            <Button variant={variant} label={label} icon={icon} previewState="pressed" />
            <StateLabel>Focus</StateLabel>
            <Button variant={variant} label={label} icon={icon} previewState="focus" />
            <StateLabel>Disabled</StateLabel>
            <Button variant={variant} label={disabledLabel ?? label} icon={icon} disabled />
          </View>
        );
      })}
      <View style={styles.group}>
        <Text variant="small" weight="semibold">
          Sizes
        </Text>
        <StateLabel>Compact, 48</StateLabel>
        <Button variant="secondary" size="compact" label="Show on map" />
        <StateLabel>Staff, 64</StateLabel>
        <Button size="staff" label="Add 2 punches" />
      </View>
    </Section>
  );
}

// Chips --------------------------------------------------------------------------------------

const FILTERS = ['Open now', 'My cards', 'Events'];
const STATUSES: CafeStatus[] = ['open', 'closingSoon', 'closed', 'new'];

function Chips() {
  const [on, setOn] = useState<Record<string, boolean>>({ 'Open now': true });
  return (
    <Section
      title="Chips"
      note="Filter chips are 38 tall inside a 48 tap area. Review tags turn white because they describe cafés."
    >
      <View style={styles.group}>
        <StateLabel>Filter chips, tap to change</StateLabel>
        <View style={styles.chipRow}>
          {FILTERS.map((name) => (
            <FilterChip
              key={name}
              label={name}
              selected={Boolean(on[name])}
              onPress={() => setOn((prev) => ({ ...prev, [name]: !prev[name] }))}
            />
          ))}
        </View>
        <StateLabel>Off, on, focus, disabled</StateLabel>
        <View style={styles.chipRow}>
          <FilterChip label="My cards" selected={false} />
          <FilterChip label="Open now" selected />
          <FilterChip label="Events" selected={false} previewState="focus" />
          <FilterChip label="Events" selected={false} disabled />
        </View>
        <StateLabel>Review tags, off and on</StateLabel>
        <View style={styles.chipRow}>
          <FilterChip label="Quiet" tone="white" selected={false} />
          <FilterChip label="Good for work" tone="white" selected />
        </View>
      </View>
      <View style={styles.group}>
        <StateLabel>Status chips</StateLabel>
        <View style={styles.chipRow}>
          {STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
        </View>
      </View>
    </Section>
  );
}

// Cards --------------------------------------------------------------------------------------

function Cards() {
  return (
    <Section
      title="Card and inner box"
      note="Card: surface, radius 24. Check-in, leaderboard, list and staff cards add a 1px line; Home, café, community and event cards have none. A card can take its accent as its border to show state. Inner box: radius 16."
    >
      <Card>
        <Heading level="section">Grove Coffee</Heading>
        <Body small color="textMuted">
          4 min walk · Open until 6 pm
        </Body>
        <InnerBox>
          <View style={styles.rulesRow}>
            <Text variant="small" weight="semibold" color="pink" style={styles.rulesText}>
              6 punches = 1 standard drink
            </Text>
            <Text variant="small" color="pink" tabular>
              Your card 4 of 6
            </Text>
          </View>
          <Label color="textMuted">The café sets its own reward. Extras cost more.</Label>
        </InnerBox>
      </Card>
      <Card padding="compact">
        <Body>Compact card, 16 padding.</Body>
      </Card>
      <Card bordered>
        <Body>Bordered card, for check-in, leaderboard, list and staff cards.</Body>
      </Card>
      <Card bordered="pink">
        <Body>Accent border to show state, here a reward that is ready.</Body>
      </Card>
    </Section>
  );
}

// Inputs -------------------------------------------------------------------------------------

function Inputs() {
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  return (
    <Section title="Text inputs" note="Phone field for +92 mobile numbers, and a plain text field.">
      <View style={styles.group}>
        <StateLabel>Try it</StateLabel>
        <PhoneField
          value={phone}
          onChangeText={(text) => {
            setPhone(text);
            setSubmitted(false);
          }}
          error={submitted ? pkMobileError(phone) : undefined}
          testID="gallery-phone"
        />
        <Button
          variant="secondary"
          size="compact"
          label="Check number"
          onPress={() => setSubmitted(true)}
        />
        <StateLabel>Empty</StateLabel>
        <PhoneField value="" />
        <StateLabel>Focus, filled</StateLabel>
        <PhoneField value="300 1234567" previewState="focus" />
        <StateLabel>Filled</StateLabel>
        <PhoneField value="300 1234567" />
        <StateLabel>Error</StateLabel>
        <PhoneField value="0300 12345" error={pkMobileError('0300 12345')} />
      </View>
      <View style={styles.group}>
        <StateLabel>Plain text field</StateLabel>
        <TextField
          label="Your name"
          placeholder="Ayesha Rana"
          helper="Shown on your reviews"
          value={name}
          onChangeText={setName}
        />
        <TextField
          label="Your name"
          value=""
          error="Add your name so cafés can see who wrote the review."
        />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[8],
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  intro: {
    gap: space[2],
  },
  section: {
    gap: space[4],
  },
  group: {
    gap: space[2],
  },
  swatchGrid: {
    gap: space[3],
  },
  swatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  swatchChip: {
    width: space[10],
    height: space[10],
    borderRadius: radii.chip,
    borderWidth: 1,
    borderColor: colors.line,
  },
  swatchText: {
    flex: 1,
  },
  typeRow: {
    gap: space[1],
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  iconCell: {
    alignItems: 'center',
    gap: space[1],
    minWidth: 72,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space[2],
  },
  rulesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space[2],
  },
  rulesText: {
    flexShrink: 1,
  },
});
