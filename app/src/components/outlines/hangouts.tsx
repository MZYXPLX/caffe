import { Calendar, Clock, MapPin, Users } from 'lucide-react-native';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { HANGOUT_REPORT_REASONS } from '../../data';
import { screenGutter } from '../../theme';
import { styles as form } from '../hangouts/FormView';
import { CHIPS, styles as tab } from '../hangouts/HangoutsTabView';
import { styles as page } from '../hangouts/HangoutView';
import { SectionHead, styles as parts } from '../hangouts/parts';
import { styles as report } from '../hangouts/ReportView';
import { styles as ask } from '../hangouts/RequestsView';
import { Field, styles as fields } from '../organiser/parts';
import { RowsCard } from '../people/parts';
import { styles as reasons } from '../people/PersonReportView';
import { FilterChip, Heading, Icon, Text, useLargeText } from '../ui';
import { InputPlace, OrganiserFrame, RadioPlace } from './forms';
import { Block, ButtonPlace, IconPlace, Line, Outline, Round } from './parts';

/** Somebody in a hangout: the picture, the first name, and since when they are here. */
const PersonPlace = () => (
  <View style={parts.row}>
    <View style={parts.person}>
      <Round size={40} />
      <View style={parts.words}>
        <Line width={72} />
        <Line variant="label" width="84%" />
      </View>
    </View>
  </View>
);

/** The chips of the Hangouts tab (21.1), from edge to edge. */
export function HangoutChipsOutline() {
  const { width: screen } = useWindowDimensions();
  return (
    <Outline name="hangouts" quiet hold>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[tab.chips, { paddingHorizontal: screenGutter(screen) }]}
      >
        {CHIPS.map((label) => (
          <FilterChip key={label} label={label} selected={false} />
        ))}
      </ScrollView>
    </Outline>
  );
}

/** Hangouts (21.1), under the chips: one of yours, and the open ones. */
export function HangoutsOutline() {
  const large = useLargeText();
  return (
    <Outline name="hangouts" style={{ gap: tab.body.gap }}>
      <View>
        <SectionHead title="Yours" />
        <View style={tab.list}>
          <View style={parts.yoursRow}>
            <View style={parts.words}>
              <Line width="58%" />
              <Line variant="small" width="82%" />
              {large ? <Line variant="small" width={40} /> : null}
            </View>
            {large ? null : <Line variant="small" width={40} />}
          </View>
        </View>
      </View>
      <View>
        <SectionHead title="Open hangouts" right="Soonest first" />
        <View style={tab.open}>
          {(['62%', '74%', '54%'] as const).map((width) => (
            <View key={width} style={parts.openCard}>
              <View style={parts.openHead}>
                <View style={parts.words}>
                  <Line variant="section" width={width} />
                </View>
                <View style={parts.openArrow}>
                  <IconPlace />
                </View>
              </View>
              <Line variant="small" width="70%" />
              <View style={parts.openFoot}>
                <Line variant="small" width="62%" />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Outline>
  );
}

/** The button that stays over the list. */
export const StartOutline = () => (
  <Outline name="hangouts" quiet hold>
    <ButtonPlace words={124} />
  </Outline>
);

/** One hangout (21.6): what it is, when, the area, how many, who started it and who is going. */
export function HangoutOutline() {
  const large = useLargeText();
  return (
    <Outline name="the hangout" style={{ gap: page.page.gap }}>
      <View style={page.head}>
        <Line variant="cafeName" width="82%" />
        <Line variant="small" width="56%" />
      </View>
      <View style={page.card}>
        {[Calendar, MapPin, Users].map((icon, i) => (
          <View key={i} style={parts.fact}>
            <View style={parts.factTile}>
              <Icon icon={icon} size="detail" color="textMuted" />
            </View>
            <View style={[parts.factWords, i === 1 ? null : parts.factAlone]}>
              <Line width={i === 1 ? '46%' : '64%'} />
              {i === 1 ? <Line variant="label" width="92%" large={2} /> : null}
            </View>
          </View>
        ))}
      </View>
      {['Started by', 'Who is going'].map((title) => (
        <View key={title}>
          <SectionHead title={title} />
          <View style={parts.people}>
            <PersonPlace />
          </View>
        </View>
      ))}
      {large ? <FootPlace /> : null}
    </Outline>
  );
}

const FootPlace = () => (
  <View style={page.foot}>
    <Line variant="small" lines={3} large={5} />
    <ButtonPlace words={92} />
  </View>
);

/** What stays at the bottom of it: a line, and the one button. With large text it is in the page. */
export const HangoutFooterOutline = () =>
  useLargeText() ? null : (
    <Outline name="the hangout" quiet hold>
      <FootPlace />
    </Outline>
  );

/** Who asked to join (21.11): the hangout, how many places, and a card with each of them. */
export function RequestsOutline() {
  const large = useLargeText();
  const half = large ? undefined : ask.half;
  return (
    <Outline name="who asked to join" style={{ gap: ask.page.gap }}>
      <View style={ask.head}>
        <Heading>Who wants to join</Heading>
        <Line variant="small" width="74%" />
      </View>
      <Block height={56} />
      <View style={ask.waiting}>
        <SectionHead title="Waiting for you" />
        {[0, 1].map((i) => (
          <View key={i} style={ask.one}>
            <PersonPlace />
            <View style={large ? ask.stacked : ask.answers}>
              <ButtonPlace kind="secondary" size="compact" words={52} style={half} />
              <ButtonPlace kind="secondary" size="compact" words={52} style={half} />
            </View>
          </View>
        ))}
      </View>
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
      <Field label="When" help="Up to 14 days ahead.">
        <View style={large ? form.stacked : form.when}>
          {[Calendar, Clock].map((icon, i) => (
            <View
              key={i}
              style={[fields.pick, form.whenBox, large ? null : i === 0 ? form.day : form.time]}
            >
              <Icon icon={icon} size="inline" color="textMuted" />
              <Line width={i === 0 ? 72 : 40} on="inner" />
            </View>
          ))}
        </View>
      </Field>
      <Field
        label="Where"
        help={change ? undefined : 'Only people you accept see the exact place.'}
      >
        <View style={form.place}>
          <Icon icon={MapPin} size="inline" color="textMuted" />
          <View style={form.flex}>
            <Line width="62%" on="inner" />
          </View>
          <IconPlace on="inner" />
        </View>
      </Field>
      <Field label="How many people" help="2 to 8, not counting you.">
        <Block height={56} />
      </Field>
    </OrganiserFrame>
  );
}

/** Report a hangout, or somebody in it (21.19). */
export const HangoutReportOutline = () => (
  <Outline name="what you can report" style={{ gap: report.page.gap }}>
    <View style={report.head}>
      <Heading>What is wrong?</Heading>
      <Line variant="small" width="66%" />
    </View>
    <View>
      <Text variant="small" weight="semibold">
        What are you reporting
      </Text>
      <View style={reasons.chips}>
        <FilterChip label="The hangout" selected={false} />
        <FilterChip label="A person" selected={false} />
      </View>
      <Line variant="label" lines={2} large={3} style={report.elsewhere} />
    </View>
    <RowsCard style={reasons.reasons}>
      {HANGOUT_REPORT_REASONS.map((reason, i) => (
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
