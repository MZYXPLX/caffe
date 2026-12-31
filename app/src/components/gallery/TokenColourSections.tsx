// Gallery sections for colour, type and icons (boards 2.1 to 2.3).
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
import { StyleSheet, View } from 'react-native';
import { Card, Icon, Label, Text } from '../ui';
import { Section, StateLabel } from './shared';
import { colors, radii, space, typeScale, type ColorToken, type TypeVariant } from '../../theme';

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
  { token: 'ink', use: 'Name and tick on the big polaroid' },
  { token: 'inkMuted', use: 'Place and date on the big polaroid' },
  { token: 'caution', use: 'Closing soon' },
  { token: 'danger', use: 'Errors, destructive' },
  { token: 'open', use: 'Kept for the old Open chip; board 3.1 draws Open plain' },
  { token: 'openBg', use: 'Kept with open' },
  { token: 'onAction', use: 'Text on action' },
  { token: 'onNeon', use: 'Text on neon fills' },
  { token: 'scrim', use: 'Behind staff dialogs' },
  { token: 'pressedOverlay', use: 'Over a pressed primary button' },
  { token: 'light', use: 'Light on the ground under an open café' },
  { token: 'shadow', use: 'Sheet shadow, at 50%' },
  { token: 'qrLight', use: 'QR code tile' },
  { token: 'qrDark', use: 'QR code modules' },
];

export function Colours() {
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

export function TypeScale() {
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

export function Icons() {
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

const styles = StyleSheet.create({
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
});
