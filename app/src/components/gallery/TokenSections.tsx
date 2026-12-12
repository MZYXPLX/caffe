// Gallery sections for the spacing, radius and border tokens. Invented example data only.
import { StyleSheet, View } from 'react-native';

import {
  borderWidth,
  colors,
  focusRing,
  gutter,
  radii,
  space,
  tapTarget,
  type ColorToken,
} from '../../theme';
import { Body, Card, Label, Text } from '../ui';
import { focusRingStyle } from '../ui/focus';
import { Group, Section, StateLabel } from './shared';

export function Spacing() {
  return (
    <Section
      title="Spacing"
      note={`A 4px grid. Screen gutter ${gutter.regular}, or ${gutter.narrow} on screens ${gutter.narrowMaxWidth} wide or narrower. Tap targets ${tapTarget.regular}, staff mode ${tapTarget.staff}.`}
    >
      <View style={styles.list}>
        {Object.entries(space).map(([step, px]) => (
          <View key={step} style={styles.spaceRow}>
            <Label color="textMuted" tabular style={styles.spaceName}>
              {`${step} · ${px}`}
            </Label>
            <View style={[styles.spaceBar, { width: px }]} />
          </View>
        ))}
      </View>
      <View style={styles.targets}>
        <View style={[styles.target, { width: tapTarget.regular, height: tapTarget.regular }]}>
          <Label tabular>{String(tapTarget.regular)}</Label>
        </View>
        <View style={[styles.target, { width: tapTarget.staff, height: tapTarget.staff }]}>
          <Label tabular>{String(tapTarget.staff)}</Label>
        </View>
      </View>
    </Section>
  );
}

const RADII: { key: keyof typeof radii; use: string }[] = [
  { key: 'card', use: 'Cards and sheets' },
  { key: 'inner', use: 'Inner boxes, inputs' },
  { key: 'button', use: 'Buttons' },
  { key: 'toggle', use: 'Toggles' },
  { key: 'switchSegment', use: 'Switch segment' },
  { key: 'iconTile', use: 'Icon tiles' },
  { key: 'chip', use: 'Chips' },
  { key: 'bar', use: 'Progress bars' },
  { key: 'barThin', use: 'Sheet handle' },
];

export function Radii() {
  return (
    <Section
      title="Radius"
      note="Nothing is pill-shaped: 24 is the largest radius. Round dots and community marks are circles."
    >
      <View style={styles.radiusGrid}>
        {RADII.map(({ key, use }) => (
          <View key={key} style={styles.radiusCell}>
            <View style={[styles.radiusBox, { borderRadius: radii[key] }]} />
            <Label tabular>{`${radii[key]} · ${use}`}</Label>
          </View>
        ))}
      </View>
    </Section>
  );
}

const ACCENT_BORDERS: { token: ColorToken; use: string }[] = [
  { token: 'pink', use: 'Pink: a reward that is ready' },
  { token: 'lime', use: 'Lime: your own leaderboard row, an active challenge' },
];

export function Borders() {
  return (
    <Section
      title="Borders"
      note={`Hairline ${borderWidth.hairline}px in line for check-in, leaderboard, list and staff cards, inputs and secondary buttons. Home, café, community and event cards have none. A card can take its accent as its border to show state.`}
    >
      <Group>
        <StateLabel>No border: Home, café, community and event cards</StateLabel>
        <Card padding="compact">
          <Body small>Margin Notes meets on Saturdays.</Body>
        </Card>
        <StateLabel>{`Line, ${borderWidth.hairline}px: check-in, leaderboard, list, staff`}</StateLabel>
        <Card padding="compact" bordered>
          <Body small>Grove Coffee · 4 min walk</Body>
        </Card>
        {ACCENT_BORDERS.map(({ token, use }) => (
          <View key={token} style={styles.list}>
            <StateLabel>{use}</StateLabel>
            <Card padding="compact" bordered={token}>
              <Text variant="small" color={token}>
                {token === 'pink' ? 'Reward ready at Grove Coffee' : '12 · You · 2,480 XP'}
              </Text>
            </Card>
          </View>
        ))}
        <StateLabel>{`Strong, ${borderWidth.strong}px: focused inputs, community mark ring`}</StateLabel>
        <View style={[styles.strong]} />
        <StateLabel>{`Focus ring, ${focusRing.width}px on the edge`}</StateLabel>
        <View style={[styles.focusSample, focusRingStyle()]} />
      </Group>
    </Section>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space[2],
  },
  spaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  spaceName: {
    minWidth: 56,
  },
  spaceBar: {
    height: space[3],
    borderRadius: radii.barThin,
    backgroundColor: colors.textMuted,
  },
  targets: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[4],
  },
  target: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  radiusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  radiusCell: {
    width: 140,
    gap: space[2],
  },
  radiusBox: {
    height: space[14],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  strong: {
    height: space[14],
    borderRadius: radii.inner,
    borderWidth: borderWidth.strong,
    borderColor: colors.text,
    backgroundColor: colors.surfaceInner,
  },
  focusSample: {
    height: space[14],
    borderRadius: radii.button,
    backgroundColor: colors.surfaceInner,
  },
});
