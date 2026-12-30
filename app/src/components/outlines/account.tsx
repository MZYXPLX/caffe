import { KeyRound, Plus, Smartphone } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { styles as notices } from '../../app/notifications';
import { styles as profile } from '../../app/profile';
import { styles as blocked } from '../../app/profile/blocked';
import { styles as goes } from '../../app/profile/delete';
import { styles as confirm } from '../../app/profile/delete/confirm';
import { useAuth } from '../../lib/auth';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { Group, LinkRow } from '../account/parts';
import { styles as form } from '../FormScreen';
import { RowsCard } from '../people/parts';
import { styles as signIn } from '../signIn/SignInRows';
import { Body, Card, Heading, Text } from '../ui';
import { styles as notice } from '../ui/NotificationRow';
import { styles as field } from '../ui/TextField';
import { styles as toggle } from '../ui/Toggle';
import { styles as verify } from '../verify/VerifyRow';
import { Block, ButtonPlace, IconPlace, Line, Outline, Round } from './parts';

/** A row that is drawn here opens nothing yet. */
const nothing = () => {};

/** A switch with its real words, before it is known whether it is on (ToggleRow). */
export const TogglePlace = ({
  label,
  help,
  divider = false,
}: {
  label: string;
  help?: string;
  divider?: boolean;
}) => (
  <View style={[toggle.row, divider ? toggle.divider : null]}>
    <View style={toggle.text}>
      <Text weight="semibold">{label}</Text>
      {help ? (
        <Text variant="small" color="textMuted">
          {help}
        </Text>
      ) : null}
    </View>
    <View style={toggle.hit}>
      <Block
        width={toggle.track.width}
        height={toggle.track.height}
        radius={toggle.track.borderRadius}
      />
    </View>
  </View>
);

/** Notifications (15.1): a day, and what came in on it. The title over it is the real one. */
export const NotificationsOutline = () => (
  <Outline name="your notifications" style={{ gap: form.body.gap }}>
    {[3, 2].map((count, group) => (
      <View key={group} style={notices.group}>
        <Line variant="label" width={group ? 72 : 38} />
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={notice.row}>
            <View style={notice.tile} />
            <View style={notice.words}>
              <Line variant="small" width="58%" />
              <Line variant="small" width="92%" lines={2} large={3} />
              <Line variant="label" width={64} />
            </View>
            {group + i ? null : (
              <Block
                width={notice.dot.width}
                height={notice.dot.height}
                radius={notice.dot.borderRadius}
                style={{ marginTop: notice.dot.marginTop }}
              />
            )}
          </View>
        ))}
      </View>
    ))}
  </Outline>
);

const FieldPlace = ({
  label,
  help,
  children,
}: {
  label: string;
  help?: string;
  children: ReactNode;
}) => (
  <View style={field.wrap}>
    <Text variant="small" weight="semibold">
      {label}
    </Text>
    {children}
    {help ? (
      <Text variant="label" color="textMuted">
        {help}
      </Text>
    ) : null}
  </View>
);

/** The neighbourhood you picked, with its real words. */
const HomeAreaPlace = () => (
  <View style={profile.field}>
    <Text variant="label">Home neighbourhood</Text>
    <View style={[profile.box, profile.input]}>
      <View style={profile.flex}>
        <Line width={96} />
      </View>
      <IconPlace />
    </View>
    <Text variant="label" color="textMuted">
      Used for rankings near you when location is off.
    </Text>
  </View>
);

/** The same on the profile itself, while the neighbourhood is still on its way. */
export const HomeAreaOutline = () => (
  <Outline name="your neighbourhood" quiet hold>
    <HomeAreaPlace />
  </Outline>
);

/** One sign-in, Google's or Apple's, with the address under it. */
const SignInPlace = ({ divider = false }: { divider?: boolean }) => (
  <View style={[signIn.row, divider ? signIn.divider : null]}>
    <View style={signIn.words}>
      <Line width={56} />
      <Line variant="label" width="82%" />
    </View>
    <Line variant="label" width={62} />
  </View>
);

/** How you sign in, on the profile. Most people have one of the two, and can add the other. */
const SignInsPlace = () => (
  <Group title="Sign-in" note="With a second one you can still get in if you lose the first.">
    <SignInPlace divider />
    <LinkRow icon={Plus} label="Add another sign-in" onPress={nothing} />
  </Group>
);

/** The same on the profile itself, while the sign-ins are still on their way. */
export const SignInsPartOutline = () => (
  <Outline name="how you sign in" quiet hold>
    <SignInsPlace />
  </Outline>
);

/** Add another sign-in: the one you have, and the button of the other. */
export const SignInsOutline = () => (
  <Outline name="how you sign in" style={{ gap: form.body.gap }}>
    <Line lines={3} large={6} />
    <Group title="Connected">
      <SignInPlace />
    </Group>
    <ButtonPlace words={164} />
  </Outline>
);

/** Delete account, make sure it is you (7.6): which sign-in it asks for, and the two buttons. */
export const DeleteConfirmOutline = () => (
  <Outline name="which sign-in to use" style={{ gap: form.body.gap }}>
    <Line variant="small" lines={2} large={4} />
    <ButtonPlace words={172} />
    <View style={confirm.block}>
      <ButtonPlace kind="secondary" words={136} />
      <ButtonPlace kind="secondary" words={128} />
    </View>
  </Outline>
);

/** Your profile (15.3), as far down as a screen shows. */
export function ProfileOutline() {
  // Only an account from the time of phone codes has a number.
  const { phone } = useAuth();
  return (
    <Outline name="your profile" style={profile.section}>
      <View style={profile.field}>
        <View style={profile.person}>
          <Round size={profile.photo.width} />
          <View style={profile.flex}>
            <Line variant="cafeName" width="72%" />
          </View>
        </View>
      </View>
      <View style={verify.row}>
        <IconPlace size="regular" />
        <View style={verify.flex}>
          <Line width={118} />
          <Line variant="label" width="84%" large={2} />
        </View>
        <IconPlace />
      </View>
      <View style={profile.ways}>
        <View style={profile.pageRow}>
          <IconPlace size="regular" />
          <View style={profile.flex}>
            <Line width={82} />
            <Line variant="label" width="84%" large={2} />
          </View>
          <IconPlace />
        </View>
        <View style={profile.pageRow}>
          <IconPlace size="regular" />
          <View style={profile.flex}>
            <Line width={58} />
            <Line variant="label" width={108} />
          </View>
          <IconPlace />
        </View>
      </View>
      <View style={profile.fields}>
        <FieldPlace label="Name" help="Shown in communities only if you turn on Show my name.">
          <View style={field.frame}>
            <View style={field.input}>
              <Line width="42%" on="inner" />
            </View>
          </View>
        </FieldPlace>
        {phone ? (
          <View style={profile.field}>
            <Text variant="label">Mobile number</Text>
            <View style={profile.box}>
              <View style={profile.flex}>
                <Line width={134} />
              </View>
              <Line variant="label" width={48} />
            </View>
          </View>
        ) : null}
        <HomeAreaPlace />
      </View>
      <SignInsPlace />
      <Group title="For cafés and communities">
        <LinkRow
          icon={KeyRound}
          label="Type a code from the Commotion team"
          onPress={nothing}
          divider
        />
        <LinkRow icon={Smartphone} label="Make this a café's counter phone" onPress={nothing} />
      </Group>
      {LEADERBOARD_SHOWN ? (
        <Group title="Leaderboard">
          <TogglePlace
            label="Hide me from the leaderboard"
            help={'You keep earning XP. Others see "A Commotion member".'}
          />
        </Group>
      ) : null}
      <Group title="Communities">
        <TogglePlace
          label="Show my name"
          help="Other members of your communities see your name. Off: you are counted, not named."
        />
      </Group>
    </Outline>
  );
}

/** The switches of the notifications you get, inside their card on the profile. */
export const NoticeSwitchesOutline = ({
  rows,
}: {
  rows: readonly { label: string; help: string }[];
}) => (
  <Outline name="your notification settings" hold>
    {rows.map((row, i) => (
      <TogglePlace key={row.label} {...row} divider={i < rows.length - 1} />
    ))}
  </Outline>
);

/** People you blocked (15.8). */
export const BlockedOutline = () => (
  <Outline name="who you blocked" style={blocked.list}>
    <Text variant="small" color="textMuted">
      You see nothing of each other. They are not told.
    </Text>
    <RowsCard>
      {[0, 1].map((i) => (
        <View key={i} style={[blocked.row, i > 0 ? blocked.divider : null]}>
          <Round size={blocked.photo.width} />
          <View style={blocked.name}>
            <Line width="82%" />
          </View>
          <ButtonPlace kind="secondary" size="compact" words={60} />
        </View>
      ))}
    </RowsCard>
  </Outline>
);

/** Delete your account (15.6): what you would lose. */
export const DeleteAccountOutline = () => (
  <Outline name="what you have" style={{ gap: form.body.gap }}>
    <Body small>
      This closes your account and removes you from Commotion and from every café. You cannot undo
      it yourself. We keep a copy that only the Commotion team can open.
    </Body>
    <Card bordered style={goes.card}>
      <Heading level="section">You lose</Heading>
      {(['74%', '58%', '66%', '82%', '70%'] as const).map((width) => (
        <View key={width} style={goes.line}>
          <IconPlace />
          <View style={goes.flex}>
            <Line width={width} />
          </View>
        </View>
      ))}
    </Card>
    <View style={goes.tick}>
      <View style={goes.box} />
      <View style={goes.flex}>
        <Line lines={2} large={3} />
      </View>
    </View>
    <View style={goes.actions}>
      <ButtonPlace kind="secondary" words={146} />
      <ButtonPlace kind="secondary" words={134} />
    </View>
  </Outline>
);
