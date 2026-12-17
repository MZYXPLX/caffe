// Gallery sections for buttons, chips, cards and text inputs (board 3.1).
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Body,
  Button,
  Card,
  FilterChip,
  Heading,
  InnerBox,
  Label,
  PhoneField,
  pkMobileError,
  StatusChip,
  Text,
  TextField,
  type ButtonVariant,
  type CafeStatus,
} from '../ui';
import { Section, StateLabel } from './shared';
import { space } from '../../theme';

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

export function Buttons() {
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

export function Chips() {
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

export function Cards() {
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

export function Inputs() {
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
  group: {
    gap: space[2],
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
