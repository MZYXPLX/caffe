import { ScrollView, useWindowDimensions, View } from 'react-native';

import { PERSON_REPORT_REASONS } from '../../data';
import { buttonHeight, screenGutter, space } from '../../theme';
import { SectionTitle, styles as info } from '../communities/parts';
import { styles as form } from '../hangouts/FormView';
import { CHIPS, styles as tab } from '../hangouts/HangoutsTabView';
import { styles as page } from '../hangouts/HangoutView';
import { styles as parts } from '../hangouts/parts';
import { styles as report } from '../hangouts/ReportView';
import { styles as ask } from '../hangouts/RequestsView';
import { Field, styles as fields } from '../organiser/parts';
import { RowsCard } from '../people/parts';
import { styles as reasons } from '../people/PersonReportView';
import { FilterChip, Heading, Text, useLargeText } from '../ui';
import { InputPlace, OrganiserFrame, RadioPlace } from './forms';
import { Block, ButtonPlace, IconPlace, Line, Outline, Round } from './parts';

/** Somebody in a hangout: the picture, the first name, and since when they are here. */
const PersonPlace = ({ divider = false }: { divider?: boolean }) => (
  <View style={[parts.row, divider ? parts.divider : null]}>
    <View style={parts.person}>
      <Round size={40} />
      <View style={parts.words}>
        <Line width={72} />
        <Line variant="label" width="84%" />
      </View>
    </View>
  </View>
);

/** Hangouts (21.1), under the bar and its headline: one of yours, and the button. */
export const HangoutsOutline = () => (
  <Outline name="hangouts" style={{ gap: tab.body.gap }}>
    <View>
      <SectionTitle>Yours</SectionTitle>
      <View style={tab.list}>
        <View style={parts.hangout}>
          <View style={parts.words}>
            <Line width="58%" />
            <Line variant="small" width="82%" />
            <Line variant="small" width="44%" />
            <Line variant="small" width="36%" />
          </View>
          <IconPlace />
        </View>
      </View>
    </View>
    <ButtonPlace words={124} />
  </Outline>
);

/** The open ones under it, with the chips from edge to edge. */
export function OpenHangoutsOutline() {
  const large = useLargeText();
  const { width: screen } = useWindowDimensions();
  const gutter = { paddingHorizontal: screenGutter(screen) };
  return (
    <Outline name="hangouts" quiet hold style={tab.open}>
      <View style={gutter}>
        <SectionTitle>Open hangouts</SectionTitle>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[tab.chips, gutter]}
      >
        {CHIPS.map((label) => (
          <FilterChip key={label} label={label} selected={false} />
        ))}
      </ScrollView>
      <View style={gutter}>
        <View style={tab.list}>
          {(['62%', '74%', '54%'] as const).map((width, i) => (
            <View key={width} style={[parts.hangout, i > 0 ? parts.divider : null]}>
              <Round size={40} />
              <View style={parts.words}>
                <Line width={width} />
                <Line variant="small" width="90%" />
                <Line variant="small" width="48%" />
                {large ? <Line variant="small" width={72} /> : null}
              </View>
              {large ? null : <Line variant="small" width={72} />}
            </View>
          ))}
        </View>
      </View>
    </Outline>
  );
}

/** One hangout (21.6): what it is, when, the area, how many, and who started it. */
export const HangoutOutline = () => (
  <Outline name="the hangout" style={{ gap: space[5] }}>
    <View style={page.head}>
      <Line variant="headline" width="82%" />
    </View>
    <View style={page.card}>
      <View style={info.infoRow}>
        <IconPlace size="small" />
        <Line width="64%" />
      </View>
      <View style={[info.infoRow, info.divider]}>
        <IconPlace size="small" />
        <Line width="42%" />
      </View>
      <View style={[info.infoRow, info.divider]}>
        <IconPlace size="small" />
        <Line width="70%" />
      </View>
    </View>
    <View style={page.hidden}>
      <IconPlace size="small" />
      <View style={page.flex}>
        <Line variant="small" width="92%" />
      </View>
    </View>
    <View>
      <SectionTitle>Started by</SectionTitle>
      <RowsCard>
        <PersonPlace />
      </RowsCard>
    </View>
  </Outline>
);

/** What stays at the bottom of it: a line, and the one button. */
export const HangoutFooterOutline = () => (
  <Outline name="the hangout" quiet hold>
    <View style={page.bottom}>
      <Line variant="small" width="88%" />
      <ButtonPlace words={92} />
    </View>
  </Outline>
);

/** Who asked to join (21.11): the hangout, and a card for each of them. */
export function RequestsOutline() {
  const large = useLargeText();
  return (
    <Outline name="who asked to join" style={{ gap: space[5] }}>
      <View style={ask.head}>
        <Line width="56%" />
        <Line variant="small" width={92} />
      </View>
      {[0, 1].map((i) => (
        <RowsCard key={i}>
          <PersonPlace />
          <View style={large ? ask.stacked : ask.answers}>
            <ButtonPlace
              kind="secondary"
              size="compact"
              words={52}
              style={large ? undefined : ask.half}
            />
            <ButtonPlace
              kind="secondary"
              size="compact"
              words={52}
              style={large ? undefined : ask.half}
            />
          </View>
        </RowsCard>
      ))}
    </Outline>
  );
}

/** Start a hangout (21.3), and the same form for one of yours (21.16). */
export function HangoutFormOutline({ change = false }: { change?: boolean }) {
  const large = useLargeText();
  return (
    <OrganiserFrame
      name={change ? 'your hangout' : 'your new hangout'}
      bottom={<ButtonPlace words={change ? 104 : 96} />}
    >
      <Field label="What" help="Everyone can read this. Leave out where it is.">
        <InputPlace width={change ? '62%' : '46%'} />
      </Field>
      <View style={form.group}>
        <View style={large ? form.stacked : form.when}>
          {['Day', 'Time'].map((label) => (
            <View key={label} style={[fields.field, large ? null : fields.pickField]}>
              <Text variant="small" weight="semibold">
                {label}
              </Text>
              <View style={fields.pick}>
                <Line width={72} on="inner" />
              </View>
            </View>
          ))}
        </View>
      </View>
      <Field label="Where" help="People see only the area until you say yes to them.">
        <View style={form.place}>
          <IconPlace size="small" on="inner" />
          <View style={form.flex}>
            <Line width="52%" on="inner" />
            {change ? <Line variant="label" width="34%" on="inner" /> : null}
          </View>
          <IconPlace on="inner" />
        </View>
      </Field>
      <Field label="How many people" help="Without you.">
        <Block height={buttonHeight.regular} />
      </Field>
    </OrganiserFrame>
  );
}

/** Report a hangout, or somebody in it (21.19). */
export const HangoutReportOutline = () => (
  <Outline name="what you can report" style={{ gap: space[5] }}>
    <View style={report.head}>
      <Heading>What is wrong?</Heading>
      <Line variant="small" width="46%" />
    </View>
    <View style={report.group}>
      <Text variant="small" weight="semibold">
        What are you reporting
      </Text>
      <RowsCard>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[report.row, i > 0 ? report.divider : null]}>
            <View style={report.flex}>
              <Line width={i ? 84 : 108} />
            </View>
            <RadioPlace />
          </View>
        ))}
      </RowsCard>
      <Line variant="label" lines={2} large={3} />
    </View>
    <RowsCard style={reasons.reasons}>
      {PERSON_REPORT_REASONS.slice(1).map((reason, i) => (
        <View key={reason} style={[reasons.reason, i > 0 ? reasons.divider : null]}>
          <Text color="textMuted" style={reasons.flex}>
            {reason}
          </Text>
          <RadioPlace />
        </View>
      ))}
    </RowsCard>
  </Outline>
);
