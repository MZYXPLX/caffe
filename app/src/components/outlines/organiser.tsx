import { View } from 'react-native';

import { ANNOUNCEMENT_MAX } from '../organiser/AnnounceViews';
import { styles as approve } from '../organiser/ApproveView';
import { styles as change } from '../organiser/ChangeEventView';
import { ABOUT_MAX, styles as edit, useTileSize } from '../organiser/EditPageView';
import { styles as manage } from '../organiser/ManageEventView';
import { MARK_HELP } from '../organiser/copy';
import { styles as events } from '../organiser/OrganiserEventsView';
import { Field, styles as parts } from '../organiser/parts';
import { styles as post } from '../organiser/PostEventView';
import { Heading, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { InputPlace, OrganiserFrame } from './forms';
import { Building, ButtonPlace, IconPlace, Line, Mark, Round } from './parts';

/** Your events (13.6): the café, the event and where it stands, a row each. */
export const OrganiserEventsOutline = () => (
  <OrganiserFrame name="your events" bottom={<ButtonPlace words={104} />}>
    <View style={events.head}>
      <Heading>Your events</Heading>
      <Line variant="small" width="36%" />
    </View>
    <View>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[events.row, i > 0 ? events.divider : null]}>
          <Building width={60} />
          <View style={events.words}>
            <View style={events.event}>
              <Line width="62%" />
              <Line variant="small" width="82%" large={2} />
              <Line variant="small" width="54%" />
            </View>
          </View>
        </View>
      ))}
    </View>
  </OrganiserFrame>
);

const Places = () => (
  <View style={parts.places}>
    <View style={parts.placesRow}>
      <View style={parts.grow}>
        <Line width={104} />
      </View>
    </View>
    <View style={parts.track} />
  </View>
);

/** One of your events (13.7): who is going, then what you can do with it. */
export function ManageEventOutline() {
  return (
    <OrganiserFrame name="your event" bottom={<ButtonPlace />}>
      <View style={manage.head}>
        <Line variant="headline" width="78%" large={2} />
        <Line variant="small" width="88%" large={2} />
      </View>
      <View style={manage.stands}>
        <Line width={118} />
      </View>
      <View>
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={[manage.tool, i > 0 ? manage.divider : null]}>
            <IconPlace />
            <View style={manage.flex}>
              <Line width="42%" />
              <Line variant="label" width="66%" large={2} />
            </View>
            <IconPlace />
          </View>
        ))}
      </View>
    </OrganiserFrame>
  );
}

/** Who wants to join (13.10): the places, then a person with two buttons each. */
export function ApproveOutline() {
  const large = useLargeText();
  return (
    <OrganiserFrame name="who wants to join">
      <View style={approve.head}>
        <Heading>Who wants to join</Heading>
        <Line variant="small" width="80%" large={2} />
      </View>
      <Places />
      <View style={approve.card}>
        <View style={approve.cardHead}>
          <Heading level="section" style={approve.flex}>
            Waiting for you
          </Heading>
          <Line variant="small" width={56} />
        </View>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[approve.person, i > 0 ? approve.divider : null]}>
            <View style={approve.who}>
              <Round size={approve.initials.minWidth} />
              <View style={approve.flex}>
                <Line width="48%" />
                <Line variant="label" width="70%" />
              </View>
            </View>
            <View style={large ? approve.stacked : approve.buttons}>
              {[58, 52].map((words) => (
                <ButtonPlace
                  key={words}
                  kind="secondary"
                  size="compact"
                  words={words}
                  style={large ? null : approve.flex}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
    </OrganiserFrame>
  );
}

/** The café it is at, which opens the list of them. */
const Cafe = () => (
  <View style={parts.cafeField}>
    <Text variant="small" weight="semibold">
      Café
    </Text>
    <View style={parts.cafePicked}>
      <Building width={60} />
      <View style={parts.cafeWords}>
        <Line variant="section" width="58%" />
        <Line variant="small" width="70%" large={2} />
      </View>
      <IconPlace />
    </View>
  </View>
);

/** A row that opens: what it is about, and what it says now. */
const Row = ({ label, first = false }: { label: string; first?: boolean }) => (
  <View style={[parts.openRow, first ? null : parts.divider]}>
    <View style={parts.openWords}>
      <Text style={parts.openLabel}>{label}</Text>
      <View style={parts.grow} />
      <Line variant="small" width={72} />
    </View>
    <IconPlace />
  </View>
);

/** The date and the two times. */
const When = () => {
  const large = useLargeText();
  return (
    <View style={[parts.when, large ? parts.whenStacked : null]}>
      {['Date', 'Starts', 'Ends'].map((label) => (
        <View key={label} style={[parts.field, large ? null : parts.pickField]}>
          <Text variant="small" weight="semibold">
            {label}
          </Text>
          <View style={parts.pick}>
            <Line width="70%" on="inner" />
          </View>
        </View>
      ))}
    </View>
  );
};

/** Post an event (13.5). */
export const PostEventOutline = () => (
  <OrganiserFrame name="your new event">
    <View style={post.head}>
      <Heading>Post an event</Heading>
      <Line variant="small" width="36%" />
    </View>
    <Field label="Title">
      <InputPlace />
    </Field>
    <Cafe />
    <When />
    <View style={post.places}>
      <Text variant="small" weight="semibold" style={post.grow}>
        Places
      </Text>
      <View style={post.steps}>
        <InputPlace width="18%" />
      </View>
    </View>
    <Field label="Description">
      <InputPlace lines={3} width="80%" />
    </Field>
    <View>
      <Row first label="Who can come" />
      <Row label="Walk-ins" />
      <Row label="Repeats" />
    </View>
  </OrganiserFrame>
);

/** Change an event's details (13.8). */
export const ChangeEventOutline = () => (
  <OrganiserFrame name="the event details">
    <Line variant="headline" width="78%" large={2} />
    <When />
    <Cafe />
    <Field label="Places">
      <InputPlace width="12%" />
    </Field>
    <Field label="Description">
      <InputPlace lines={3} width="80%" />
    </Field>
    <View style={change.group}>
      <Row first label="Walk-ins" />
    </View>
  </OrganiserFrame>
);

/** Edit your community's page (13.2). */
export function EditPageOutline() {
  const tile = useTileSize();
  return (
    <OrganiserFrame name="your page">
      <View style={edit.markRow}>
        <Mark size="page" />
        <View style={edit.flex}>
          <Text weight="semibold">Your mark</Text>
          <View style={edit.link}>
            <Line variant="small" width={96} />
          </View>
        </View>
      </View>
      <Text variant="label" color="textMuted" style={edit.tight}>
        {MARK_HELP}
      </Text>
      <Field label="Name" help="To change the name, message the Commotion team.">
        <InputPlace />
      </Field>
      <Field label="What you are" help="Two or three words. It shows under your name.">
        <InputPlace width="36%" />
      </Field>
      <Field label="About" right={`0 of ${ABOUT_MAX}`}>
        <InputPlace lines={5} width="86%" />
      </Field>
      <View style={edit.photos}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[edit.photo, tile]} />
        ))}
      </View>
    </OrganiserFrame>
  );
}

/** Write an announcement (13.3). */
export const AnnounceOutline = () => (
  <OrganiserFrame name="your announcement" bottom={<ButtonPlace words={148} />}>
    <Heading>Tell your community</Heading>
    <Field label="Message" right={`0 of ${ANNOUNCEMENT_MAX}`}>
      <InputPlace lines={6} width="82%" />
    </Field>
    <ButtonPlace kind="secondary" words={120} />
    <View style={parts.notice}>
      <IconPlace size="small" on="inner" />
      <Line variant="small" lines={2} large={4} on="inner" style={parts.flex} />
    </View>
  </OrganiserFrame>
);
