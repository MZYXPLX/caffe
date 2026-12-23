// Profile and settings (7.3), and the café owner's variant (7.4). A switch changes at once; the
// name has its own Save. The first version (D110, D111) keeps the name, the number, the two privacy
// switches, Your café, Delete account and Sign out. Your page and People you blocked come with hangouts.
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  ContactRound,
  Download,
  FileText,
  MessageCircle,
  Smartphone,
  Store,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Pressable, Share, StyleSheet, View } from 'react-native';

import { Group, LinkRow, ReadState } from '../components/account/parts';
import { AskSheet } from '../components/communities/parts';
import { ErrorLine } from '../components/ErrorLine';
import { FormScreen } from '../components/FormScreen';
import { SignInGate } from '../components/SignInGate';
import { LoadingList, ReadFailed } from '../components/states';
import {
  Body,
  Button,
  Heading,
  Icon,
  Label,
  PressableScale,
  Text,
  TextField,
  ToggleRow,
} from '../components/ui';
import {
  accountData,
  NOTICE_SWITCHES,
  useAccountSettings,
  useOwnedCafes,
  type AccountSettings,
  type NoticeSwitch,
  type Retryable,
} from '../data';
import { useAuth } from '../lib/auth';
import type { OwnedCafe } from '../lib/counter';
import { useCounterSource } from '../lib/counterSource';
import { PUSHES_WORK, useFirstVersion } from '../lib/firstVersion';
import { FRIENDS_PATH } from '../lib/friends';
import { forgetPageChanges } from '../lib/pageChanges';
import { formatE164 } from '../lib/phone';
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX,
  useProfile,
  type Profile,
  type ProfilePatch,
} from '../lib/profile';
import { initials } from '../lib/staffCopy';
import { borderWidth, circle, colors, radii, space, tapTarget } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const firstVersion = useFirstVersion();
  return (
    <FormScreen
      testID="profile"
      title="Profile"
      street={!firstVersion}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
    >
      <SignInGate title="Sign in to see your profile" next="/profile">
        <ProfileForm />
      </SignInGate>
    </FormScreen>
  );
}

function ProfileForm() {
  const { state, reload, save } = useProfile();

  if (state.status === 'loading') {
    return (
      <View style={styles.loading}>
        <LoadingList label="Loading your profile" />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View style={styles.section}>
        <ReadFailed onRetry={reload} />
      </View>
    );
  }
  return <ProfileEditor profile={state.profile} save={save} />;
}

const NOT_SAVED = 'Could not save. Check your connection and try again.';

function ProfileEditor({
  profile,
  save,
}: {
  profile: Profile;
  save: (patch: ProfilePatch) => Promise<boolean>;
}) {
  const router = useRouter();
  const { phone } = useAuth();
  // The first version leaves out the photo, the neighbourhood, Help, Export and the Terms row.
  const firstVersion = useFirstVersion();
  // One read for the photo, the neighbourhood and the notification switches.
  const account = useAccountSettings(!firstVersion || PUSHES_WORK);
  const settings = !firstVersion && account.loaded.status === 'ready' ? account.loaded.data : null;
  const [draftName, setDraftName] = useState(profile.display_name ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);

  const name = cleanDisplayName(draftName);
  const dirty = name !== profile.display_name;

  async function saveName() {
    setSaving(true);
    setMessage(null);
    const ok = await save({ display_name: name });
    setSaving(false);
    setMessage(ok ? { kind: 'saved', text: 'Saved.' } : { kind: 'error', text: NOT_SAVED });
  }

  return (
    <View style={styles.section}>
      {firstVersion ? null : <PhotoAndName name={profile.display_name} settings={settings} />}
      {firstVersion ? null : <YourPageRow />}
      <View style={styles.fields}>
        <TextField
          testID="profile-name"
          label="Name"
          value={draftName}
          onChangeText={(text) => {
            setDraftName(text);
            setMessage(null);
          }}
          placeholder="Your name"
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          maxLength={DISPLAY_NAME_MAX}
          helper="Shown in communities only if you turn on Show my name."
        />
        {message?.kind === 'error' ? <ErrorLine text={message.text} /> : null}
        {message?.kind === 'saved' ? (
          <Body small color="textMuted" accessibilityLiveRegion="polite" testID="profile-saved">
            {message.text}
          </Body>
        ) : null}
        {dirty || saving ? (
          <Button
            testID="profile-save"
            label={saving ? 'Saving' : 'Save changes'}
            onPress={() => void saveName()}
            disabled={saving}
          />
        ) : null}
        <View style={styles.field}>
          <Label>Mobile number</Label>
          <View style={styles.box}>
            <Text tabular testID="profile-phone" style={styles.flex}>
              {phone ? formatE164(phone) : ''}
            </Text>
            <Label color="textMuted">Verified</Label>
          </View>
        </View>
        {settings ? <HomeArea settings={settings} /> : null}
      </View>
      <YourCafeCard />
      <Privacy profile={profile} save={save} />
      {/* The push switches, once there are pushes to switch (D111). */}
      {PUSHES_WORK ? <Notifications {...account} /> : null}
      {firstVersion ? null : (
        <Group title="People">
          <LinkRow
            icon={Users}
            label="Friends"
            onPress={() => router.push(FRIENDS_PATH as Href)}
            divider
            testID="profile-friends"
          />
          <LinkRow
            icon={Ban}
            label="People you blocked"
            onPress={() => router.push('/profile/blocked' as Href)}
            testID="profile-blocked"
          />
        </Group>
      )}
      <HelpAndData />
      <SignOut />
    </View>
  );
}

/** The person's photo or initials, large, and their name. */
function PhotoAndName({
  name,
  settings,
}: {
  name: string | null;
  settings: AccountSettings | null;
}) {
  const [failed, setFailed] = useState(false);

  async function change() {
    setFailed(false);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      const uri = picked.canceled ? null : picked.assets[0]?.uri;
      if (uri) await accountData().setPhoto(uri);
    } catch {
      setFailed(true);
    }
  }

  return (
    <View style={styles.field}>
      <View style={styles.person}>
        <View style={styles.photo} importantForAccessibility="no-hide-descendants">
          {settings?.photo ? (
            <Image source={{ uri: settings.photo }} style={styles.picture} testID="profile-photo" />
          ) : (
            <Text variant="code">{initials(name ?? '')}</Text>
          )}
        </View>
        <View style={styles.flex}>
          <Heading level="cafeName" accessibilityRole="header">
            {name ?? 'Your name'}
          </Heading>
          {settings?.canChangePhoto ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void change()}
              style={styles.link}
              testID="profile-change-photo"
            >
              <Text variant="small" weight="semibold" style={styles.underline}>
                {settings.photo ? 'Change photo' : 'Add a photo'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {failed ? <ErrorLine text="Could not change your photo. Try again." /> : null}
    </View>
  );
}

/** The way to your own page (7.22), before you meet people. */
function YourPageRow() {
  const router = useRouter();
  const note = 'What people see before they meet you';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Your page. ${note}`}
      onPress={() => router.push('/profile/page' as Href)}
      style={styles.pageRow}
      testID="profile-page"
    >
      <Icon icon={ContactRound} />
      <View style={styles.flex}>
        <Text weight="semibold">Your page</Text>
        <Label color="textMuted">{note}</Label>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

/** The neighbourhood that stands in for the phone's place while location is off. */
function HomeArea({ settings }: { settings: AccountSettings }) {
  const [picking, setPicking] = useState(false);
  const [failed, setFailed] = useState(false);

  const pick = (area: string) => {
    setPicking(false);
    setFailed(false);
    accountData()
      .setArea(area)
      .catch(() => setFailed(true));
  };
  return (
    <View style={styles.field}>
      <Label>Home neighbourhood</Label>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Home neighbourhood, ${settings.area}`}
        onPress={() => setPicking(true)}
        style={[styles.box, styles.input]}
        testID="profile-area"
      >
        <Text style={styles.flex}>{settings.area}</Text>
        <Icon icon={ChevronDown} size="inline" />
      </PressableScale>
      <Label color="textMuted">Used for rankings near you when location is off.</Label>
      {failed ? <ErrorLine text={NOT_SAVED} /> : null}
      <AskSheet
        visible={picking}
        title="Home neighbourhood"
        onClose={() => setPicking(false)}
        testID="area-sheet"
      >
        <View accessibilityRole="radiogroup">
          {settings.areas.map((area) => (
            <Pressable
              key={area}
              accessibilityRole="radio"
              accessibilityState={{ checked: area === settings.area }}
              accessibilityLabel={area}
              onPress={() => pick(area)}
              style={styles.areaRow}
              testID={`area-${area}`}
            >
              <Text weight={area === settings.area ? 'semibold' : 'regular'} style={styles.flex}>
                {area}
              </Text>
              {area === settings.area ? <Icon icon={Check} size="inline" /> : null}
            </Pressable>
          ))}
        </View>
      </AskSheet>
    </View>
  );
}

/** Hide me from the leaderboard and Show my name: each saves at once, and goes back if it fails. */
function Privacy({
  profile,
  save,
}: {
  profile: Profile;
  save: (patch: ProfilePatch) => Promise<boolean>;
}) {
  const [sending, setSending] = useState<ProfilePatch>({});
  const [failed, setFailed] = useState(false);
  const shown = { ...profile, ...sending };

  const change = async (patch: ProfilePatch) => {
    setFailed(false);
    setSending((was) => ({ ...was, ...patch }));
    const ok = await save(patch);
    setSending((was) => Object.fromEntries(Object.entries(was).filter(([key]) => !(key in patch))));
    if (!ok) setFailed(true);
  };
  return (
    <>
      <Group title="Leaderboard">
        <ToggleRow
          testID="toggle-hide-boards"
          label="Hide me from the leaderboard"
          help={'You keep earning XP. Others see "A Commotion member".'}
          value={shown.hidden_from_boards}
          onValueChange={(on) => void change({ hidden_from_boards: on })}
        />
      </Group>
      <Group title="Communities">
        <ToggleRow
          testID="toggle-show-name"
          label="Show my name"
          help="Other members of your communities see your name. Off: you are counted, not named."
          value={shown.show_name}
          onValueChange={(on) => void change({ show_name: on })}
        />
      </Group>
      {failed ? <ErrorLine text={NOT_SAVED} testID="switch-error" /> : null}
    </>
  );
}

const SWITCH_ROWS: Record<NoticeSwitch, { label: string; help: string }> = {
  punches: { label: 'Punches added', help: 'After each check in' },
  rewards: { label: 'Reward ready', help: 'When a card is complete' },
  challenges: { label: 'Challenges', help: 'New and completed challenges' },
  events: { label: 'Your events', help: 'Reminders, changes and waitlist places' },
  season: { label: 'Season updates', help: 'Your position and season ending' },
};

/** Which notifications come. With the phone's own switch off they are grey, and a line opens it. */
function Notifications({ loaded, retry }: Retryable<AccountSettings | null>) {
  if (loaded.status !== 'ready') {
    return (
      <Group title="Notifications">
        <View style={styles.unready}>
          <ReadState
            status={loaded.status}
            loading="Loading your notification settings"
            part
            onRetry={retry}
          />
        </View>
      </Group>
    );
  }
  if (!loaded.data) {
    return (
      <Group title="Notifications" testID="notices-unavailable">
        <Body color="textMuted" style={styles.unready}>
          Not connected yet. Commotion sends nothing to your phone for now.
        </Body>
      </Group>
    );
  }
  return <NoticeSwitches settings={loaded.data} />;
}

function NoticeSwitches({ settings }: { settings: AccountSettings }) {
  const [failed, setFailed] = useState(false);
  const { switches, phoneAllows } = settings;
  const run = (write: Promise<void>) => {
    setFailed(false);
    write.catch(() => setFailed(true));
  };
  return (
    <View style={styles.field}>
      <Group title="Notifications">
        {NOTICE_SWITCHES.map((which, i) => (
          <ToggleRow
            key={which}
            testID={`toggle-${which}`}
            {...SWITCH_ROWS[which]}
            value={switches[which]}
            disabled={!phoneAllows}
            onValueChange={(on) => run(accountData().setSwitch(which, on))}
            divider={i < NOTICE_SWITCHES.length - 1}
          />
        ))}
      </Group>
      {phoneAllows ? null : (
        <>
          <Label color="textMuted">Notifications are off for Commotion on this phone.</Label>
          <Button
            variant="secondary"
            size="compact"
            label="Turn on in phone settings"
            onPress={() => run(accountData().turnOnNotifications())}
            testID="phone-settings"
          />
        </>
      )}
      {failed ? <ErrorLine text={NOT_SAVED} /> : null}
    </View>
  );
}

function HelpAndData() {
  const router = useRouter();
  const firstVersion = useFirstVersion();
  const [note, setNote] = useState<string | null>(null);

  async function exportData() {
    setNote(null);
    try {
      const text = await accountData().exportData();
      if (text === null) setNote('Your data cannot be exported from the app yet.');
      else await Share.share({ title: 'My Commotion data', message: text });
    } catch {
      setNote('Could not export your data. Check your connection and try again.');
    }
  }
  return (
    <>
      {firstVersion ? null : (
        <Group title="Help">
          <LinkRow
            icon={MessageCircle}
            label="Answers, and how to reach us"
            onPress={() => router.push('/profile/help' as Href)}
            testID="profile-help"
          />
        </Group>
      )}
      <View style={styles.field}>
        <Group
          title="Your data"
          note="Deleting signs you out at once and takes away your punch cards, rewards and XP at every café. After 30 days your account is erased for good. You cannot undo it."
        >
          {firstVersion ? null : (
            <>
              <LinkRow
                icon={Download}
                label="Export my data"
                opens={false}
                onPress={() => void exportData()}
                divider
                testID="profile-export"
              />
              <LinkRow
                icon={FileText}
                label="Terms and privacy policy"
                opens={false}
                onPress={() =>
                  setNote('Placeholder: the Terms and the Privacy policy are not written yet.')
                }
                divider
                testID="profile-terms"
              />
            </>
          )}
          <LinkRow
            icon={Trash2}
            label="Delete my account"
            danger
            opens={false}
            onPress={() => router.push('/profile/delete' as Href)}
            testID="profile-delete"
          />
        </Group>
        {note ? (
          <Body small accessibilityLiveRegion="polite" testID="data-note">
            {note}
          </Body>
        ) : null}
      </View>
    </>
  );
}

/** Sign out, with a check first (7.11). The first version signs out at once, as it did. */
function SignOut() {
  const router = useRouter();
  const { phone, signOut } = useAuth();
  const firstVersion = useFirstVersion();
  // `ask` opens the check, for the board preview of 7.11.
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const [asking, setAsking] = useState(ask === 'signOut');
  const [signingOut, setSigningOut] = useState(false);

  async function onSignOut() {
    setSigningOut(true);
    await signOut();
    forgetPageChanges();
    setAsking(false);
    router.dismissTo('/' as Href);
  }
  // Non-breaking spaces: the number stays on one line.
  const number = phone ? formatE164(phone).replace(/ /g, '\u00a0') : 'your number';
  return (
    <>
      <Button
        testID="sign-out"
        variant="secondary"
        size="compact"
        label={signingOut ? 'Signing out' : 'Sign out'}
        onPress={firstVersion ? () => void onSignOut() : () => setAsking(true)}
        disabled={signingOut}
      />
      <AskSheet
        visible={asking}
        title="Sign out?"
        onClose={() => setAsking(false)}
        testID="sign-out-sheet"
      >
        <Body small>
          {`Your punches, rewards and XP are kept under ${number}. You cannot check in until you sign in again.`}
        </Body>
        <View style={styles.answers}>
          <Button
            label={signingOut ? 'Signing out' : 'Sign out'}
            onPress={() => void onSignOut()}
            disabled={signingOut}
            testID="sign-out-confirm"
          />
          <Button
            variant="secondary"
            label="Stay signed in"
            onPress={() => setAsking(false)}
            disabled={signingOut}
            testID="sign-out-stay"
          />
        </View>
      </AskSheet>
    </>
  );
}

/**
 * Owners only (7.4): Manage café, one row for each live café they own, and making this phone the
 * café's shared counter phone (D44). Both ask when Profile opens, so Home asks nothing for them.
 */
function YourCafeCard() {
  const router = useRouter();
  const { userId } = useAuth();
  const source = useCounterSource();
  const owned = useOwnedCafes();
  const managed = owned.status === 'ready' ? (owned.data ?? []) : [];
  const [cafes, setCafes] = useState<OwnedCafe[]>([]);

  useEffect(() => {
    let active = true;
    if (!source || !userId) return;
    source
      .ownedCafes(userId)
      .then((list) => active && setCafes(list))
      // Not an owner, or offline: the row stays hidden.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [source, userId]);

  if (cafes.length === 0 && managed.length === 0) return null;
  const names = cafes.map((cafe) => cafe.cafeName).join(', ');
  return (
    <Group
      title="Your café"
      testID="profile-counter"
      note={
        cafes.length > 0
          ? `You own ${names}. Make this phone the café's shared counter phone: baristas unlock it with their name and PIN.`
          : undefined
      }
    >
      {managed.map((cafe, i) => (
        <LinkRow
          key={cafe.id}
          testID={`profile-manage-${cafe.id}`}
          icon={Store}
          label={`Manage ${cafe.name}`}
          onPress={() =>
            router.push({
              pathname: '/owner/[cafeId]',
              params: { cafeId: cafe.id },
            } as unknown as Href)
          }
          divider={i < managed.length - 1 || cafes.length > 0}
        />
      ))}
      {cafes.length > 0 ? (
        <LinkRow
          testID="profile-counter-setup"
          icon={Smartphone}
          label="Set up this phone as the counter"
          onPress={() => router.push('/counter-setup' as Href)}
        />
      ) : null}
    </Group>
  );
}

const PHOTO = 72;

const styles = StyleSheet.create({
  pageRow: {
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  section: {
    gap: space[6],
  },
  fields: {
    gap: 14,
  },
  field: {
    gap: space[2],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  box: {
    minHeight: 52,
    paddingVertical: space[2],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  input: {
    backgroundColor: colors.surfaceInner,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: circle(PHOTO),
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  picture: {
    width: PHOTO,
    height: PHOTO,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  areaRow: {
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  unready: {
    paddingVertical: space[4],
  },
  answers: {
    gap: 10,
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
});
