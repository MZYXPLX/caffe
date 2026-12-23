import { View } from 'react-native';

import { ANNOUNCEMENT_MAX } from '../organiser/AnnounceViews';
import { styles as approve } from '../organiser/ApproveView';
import { styles as change } from '../organiser/ChangeEventView';
import { ABOUT_MAX, styles as edit, useTileSize } from '../organiser/EditPageView';
import { styles as manage } from '../organiser/ManageEventView';
import { styles as events } from '../organiser/OrganiserEventsView';
import { Field, styles as parts } from '../organiser/parts';
import { styles as propose } from '../organiser/ProposeEventView';
import { Heading, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { InputPlace, OrganiserFrame, RadioPlace } from './forms';
import { Building, ButtonPlace, IconPlace, Line, Mark, Round } from './parts';

/** Your events (13.4): a row each, with what is happening to it. */
export const OrganiserEventsOutline = () => (
  <OrganiserFrame name="your events" bottom={<ButtonPlace words={128} />}>
    <View style={events.head}>
      <Heading>Your events</Heading>
      <Line variant="small" width="72%" />
    </View>
    <View style={events.list}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[events.row, i > 0 ? events.divider : null]}>
          <View style={events.flex}>
            <Line width="58%" />
            <Line variant="small" width="82%" large={2} />
            <Line variant="small" width="46%" />
          </View>
          <IconPlace />
        </View>
      ))}
    </View>
  </OrganiserFrame>
);

const Places = ({ chip = false }: { chip?: boolean }) => (
  <View style={parts.places}>
    <View style={parts.placesRow}>
      <View style={parts.grow}>
        <Line width={104} />
      </View>
      {chip ? (
        <View style={manage.chip}>
          <Line variant="label" width={128} on="inner" />
        </View>
      ) : null}
    </View>
    <View style={parts.track} />
  </View>
);

/** One of your events (13.5): who is going, then what you can do with it. */
export function ManageEventOutline({ whole }: { whole: boolean }) {
  return (
    <OrganiserFrame name="your event" bottom={<ButtonPlace kind="secondary" words={94} />}>
      <View style={manage.head}>
        <Line variant="headline" width="78%" large={2} />
        <Line variant="small" width="88%" large={2} />
      </View>
      <View style={manage.card}>
        <Places chip />
        {whole ? <Line variant="small" width="76%" large={2} /> : null}
      </View>
      <Line variant="small" width="58%" large={2} />
      <View style={manage.tools}>
        {Array.from({ length: whole ? 4 : 3 }, (_, i) => (
          <View key={i} style={[manage.tool, i > 0 ? manage.divider : null]}>
            <IconPlace />
            <View style={manage.flex}>
              <Line width="46%" />
              <Line variant="small" width="78%" large={2} />
            </View>
            <IconPlace />
          </View>
        ))}
      </View>
    </OrganiserFrame>
  );
}

/** Who wants to join (13.8): the places, then a person with two buttons each. */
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

/** The cafés to choose a host from. */
const Cafes = ({ count }: { count: number }) => (
  <View style={parts.cafes}>
    {Array.from({ length: count }, (_, i) => (
      <View key={i} style={[parts.cafe, i > 0 ? parts.divider : null]}>
        <Building width={44} />
        <View style={parts.flex}>
          <Line width="54%" />
          <Line variant="label" width="68%" />
        </View>
        <RadioPlace />
      </View>
    ))}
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

/** Propose an event (13.1). */
export const ProposeEventOutline = () => (
  <OrganiserFrame name="your new event">
    <View style={propose.head}>
      <Heading>Propose an event</Heading>
      <Line variant="small" width="72%" />
    </View>
    <Field label="Title">
      <InputPlace />
    </Field>
    <Field label="Description">
      <InputPlace lines={3} width="80%" />
    </Field>
    <View style={propose.group}>
      <View>
        <Text variant="small" weight="semibold">
          Host café
        </Text>
        <Text variant="label" color="textMuted">
          Partner cafés only. The café accepts or declines.
        </Text>
      </View>
      <Cafes count={5} />
    </View>
  </OrganiserFrame>
);

/** Change an event's details (13.6). */
export const ChangeEventOutline = () => (
  <OrganiserFrame name="the event details">
    <Line variant="headline" width="78%" large={2} />
    <When />
    <View style={change.group}>
      <Text variant="small" weight="semibold">
        Host café
      </Text>
      <Cafes count={2} />
    </View>
    <Field label="Places">
      <InputPlace width="12%" />
    </Field>
    <Field label="Description">
      <InputPlace lines={3} width="80%" />
    </Field>
  </OrganiserFrame>
);

/** Edit your community's page (13.2). `uploads` as on the page: its mark and photos. */
export function EditPageOutline({ uploads }: { uploads: boolean }) {
  const tile = useTileSize();
  return (
    <OrganiserFrame name="your page">
      {uploads ? (
        <>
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
            Square, at least 512 px, plain background. Until then people see your initials.
          </Text>
        </>
      ) : null}
      <Field label="Name" help="To change the name, message the Commotion team.">
        <InputPlace />
      </Field>
      <Field label="What you are" help="Two or three words. It shows under your name.">
        <InputPlace width="36%" />
      </Field>
      <Field label="About" right={`0 of ${ABOUT_MAX}`}>
        <InputPlace lines={5} width="86%" />
      </Field>
      {uploads ? (
        <View style={edit.photos}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[edit.photo, tile]} />
          ))}
        </View>
      ) : null}
    </OrganiserFrame>
  );
}

/** Write an announcement (13.9). */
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
