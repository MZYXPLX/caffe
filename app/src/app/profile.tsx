// Profile and settings (7.3), and the café owner's variant (7.4). A switch changes at once; the
// name has its own Save. The first version leaves out Help, the push switches wait for pushes, and
// hiding from the leaderboard waits for the leaderboard (lib/firstVersion.ts).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  ContactRound,
  Download,
  FileText,
  KeyRound,
  MessageCircle,
  Plus,
  Smartphone,
  Store,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { Group, LinkRow, ReadState } from '../components/account/parts';
import { AskSheet } from '../components/communities/parts';
import { ErrorLine } from '../components/ErrorLine';
import { FormScreen } from '../components/FormScreen';
import { openLegal } from '../components/LegalLine';
import {
  HomeAreaOutline,
  NoticeSwitchesOutline,
  ProfileOutline,
  SignInsPartOutline,
} from '../components/outlines/account';
import { SignInGate } from '../components/SignInGate';
import { SignInRows } from '../components/signIn/SignInRows';
import { ReadFailed } from '../components/states';
import {
  Body,
  Button,
  Heading,
  Icon,
  Label,
  Picture,
  PressableScale,
  Text,
  TextField,
  ToggleRow,
} from '../components/ui';
import { VerifyRow } from '../components/verify/VerifyRow';
import {
  accountData,
  NOTICE_SWITCHES,
  useAccountSettings,
  useCounterCafes,
  useOwnedCafes,
  useSignIns,
  useUnreadChats,
  useVerification,
  type AccountSettings,
  type NoticeSwitch,
  type Retryable,
} from '../data';
import { useAuth } from '../lib/auth';
import { unreadText } from '../lib/chats';
import { LEADERBOARD_SHOWN, PUSHES_WORK, useFirstVersion } from '../lib/firstVersion';
import { FRIENDS_PATH } from '../lib/friends';
import { forgetPageChanges } from '../lib/pageChanges';
import { WORDS_REFUSED } from '../lib/pageRefusal';
import { formatE164 } from '../lib/phone';
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX,
  useProfile,
  type Profile,
  type ProfilePatch,
  type ProfileSaved,
} from '../lib/profile';
import { missingProviders } from '../lib/signInMethods';
import { initials } from '../lib/staffCopy';
import { CHANGE_PICTURE } from '../lib/verify/gate';
import { AND_REWARDS } from '../lib/xpWords';
import { borderWidth, circle, colors, radii, space, tapTarget } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const { status } = useAuth();
  return (
    <FormScreen
      testID="profile"
      title="Profile"
      street
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
    >
      <SignInGate title="Sign in to see your profile" next="/profile" outline={<ProfileOutline />}>
        <ProfileForm />
      </SignInGate>
      {status === 'signedOut' ? <CafesAndCommunities /> : null}
    </FormScreen>
  );
}

function ProfileForm() {
  const { state, reload, save } = useProfile();

  if (state.status === 'loading') return <ProfileOutline />;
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
  save: (patch: ProfilePatch) => Promise<ProfileSaved>;
}) {
  const router = useRouter();
  const { phone } = useAuth();
  // One read for the photo, the neighbourhood and the notification switches.
  const account = useAccountSettings();
  // One read for the picture and the row about the check.
  const checked = useVerification();
  const settings = account.loaded.status === 'ready' ? account.loaded.data : null;
  const [draftName, setDraftName] = useState(profile.display_name ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);

  const name = cleanDisplayName(draftName);
  const dirty = name !== profile.display_name;

  async function saveName() {
    setSaving(true);
    setMessage(null);
    const done = await save({ display_name: name });
    setSaving(false);
    if (done.ok) setMessage({ kind: 'saved', text: 'Saved.' });
    else {
      setMessage({ kind: 'error', text: done.reason === 'words' ? WORDS_REFUSED : NOT_SAVED });
    }
  }

  return (
    <View style={styles.section}>
      <PhotoAndName
        name={profile.display_name}
        settings={settings}
        approved={checked.status === 'ready' ? (checked.data?.picture ?? null) : null}
      />
      <VerifyRow loaded={checked} />
      <View style={styles.ways}>
        <YourPageRow />
        <FriendsRow />
      </View>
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
        {phone ? (
          <View style={styles.field}>
            <Label>Mobile number</Label>
            <View style={styles.box}>
              <Text tabular testID="profile-phone" style={styles.flex}>
                {formatE164(phone)}
              </Text>
              <Label color="textMuted">Verified</Label>
            </View>
          </View>
        ) : null}
        {settings ? <HomeArea settings={settings} /> : null}
        {account.loaded.status === 'loading' ? <HomeAreaOutline /> : null}
      </View>
      <SignIns />
      <YourCafeCard />
      <Privacy profile={profile} save={save} />
      {/* The push switches, once there are pushes to switch (D111). */}
      {PUSHES_WORK ? <Notifications {...account} /> : null}
      <Group title="People">
        <LinkRow
          icon={Ban}
          label="People you blocked"
          onPress={() => router.push('/profile/blocked' as Href)}
          testID="profile-blocked"
        />
      </Group>
      <HelpAndData />
      <SignOut />
    </View>
  );
}

/** The person's approved picture or initials, large, and their name. A new one needs a new video. */
function PhotoAndName({
  name,
  settings,
  approved,
}: {
  name: string | null;
  settings: AccountSettings | null;
  /** The picture our team approved. */
  approved: string | null;
}) {
  const router = useRouter();
  const photo = approved ?? settings?.photo ?? null;
  const [gone, setGone] = useState<string | null>(null);

  return (
    <View style={styles.field}>
      <View style={styles.person}>
        <View style={styles.photo} importantForAccessibility="no-hide-descendants">
          {photo && gone !== photo ? (
            <Picture
              uri={photo}
              face={PHOTO}
              onGone={() => setGone(photo)}
              testID="profile-photo"
            />
          ) : (
            <Text variant="code">{initials(name ?? '')}</Text>
          )}
        </View>
        <View style={styles.flex}>
          <Heading level="cafeName" accessibilityRole="header">
            {name ?? 'Your name'}
          </Heading>
          {settings ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(CHANGE_PICTURE)}
              style={styles.link}
              testID="profile-change-photo"
            >
              <Text variant="small" weight="semibold" style={styles.underline}>
                {photo ? 'Change photo' : 'Add a photo'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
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

/** Your friends and your messages, near the top. Nobody else sees how many there are of either. */
function FriendsRow() {
  const router = useRouter();
  const unread = useUnreadChats();
  const news =
    unread > 0 ? `${unreadText(unread)} new ${unread === 1 ? 'message' : 'messages'}` : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={['Friends', news, 'Only you see this'].filter(Boolean).join('. ')}
      onPress={() => router.push(FRIENDS_PATH as Href)}
      style={styles.pageRow}
      testID="profile-friends"
    >
      <Icon icon={Users} />
      <View style={styles.flex}>
        <Text weight="semibold">Friends</Text>
        <Label color={news ? 'text' : 'textMuted'}>
          {news ? `${news}. Only you see this` : 'Only you see this'}
        </Label>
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
  save: (patch: ProfilePatch) => Promise<ProfileSaved>;
}) {
  const [sending, setSending] = useState<ProfilePatch>({});
  const [failed, setFailed] = useState(false);
  const shown = { ...profile, ...sending };

  const change = async (patch: ProfilePatch) => {
    setFailed(false);
    setSending((was) => ({ ...was, ...patch }));
    const { ok } = await save(patch);
    setSending((was) => Object.fromEntries(Object.entries(was).filter(([key]) => !(key in patch))));
    if (!ok) setFailed(true);
  };
  return (
    <>
      {LEADERBOARD_SHOWN ? (
        <Group title="Leaderboard">
          <ToggleRow
            testID="toggle-hide-boards"
            label="Hide me from the leaderboard"
            help={'You keep earning XP. Others see "A Commotion member".'}
            value={shown.hidden_from_boards}
            onValueChange={(on) => void change({ hidden_from_boards: on })}
          />
        </Group>
      ) : null}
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
  punches: { label: 'Punches added', help: 'After each scan' },
  rewards: { label: 'Reward ready', help: 'When a card is complete' },
  challenges: { label: 'Challenges', help: 'New and completed challenges' },
  events: { label: 'Your events', help: 'Reminders, changes and waitlist places' },
  season: { label: 'Season updates', help: 'Your position and season ending' },
};
const shownSwitches = () =>
  NOTICE_SWITCHES.filter(
    (which) => LEADERBOARD_SHOWN || (which !== 'challenges' && which !== 'season'),
  );

/** Which notifications come. With the phone's own switch off they are grey, and a line opens it. */
function Notifications({ loaded, retry }: Retryable<AccountSettings | null>) {
  if (loaded.status !== 'ready') {
    return (
      <Group title="Notifications">
        <View style={styles.unready}>
          <ReadState
            status={loaded.status}
            outline={
              <NoticeSwitchesOutline rows={shownSwitches().map((which) => SWITCH_ROWS[which])} />
            }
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
        {shownSwitches().map((which, i, all) => (
          <ToggleRow
            key={which}
            testID={`toggle-${which}`}
            {...SWITCH_ROWS[which]}
            value={switches[which]}
            disabled={!phoneAllows}
            onValueChange={(on) => run(accountData().setSwitch(which, on))}
            divider={i < all.length - 1}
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
  // Answered on WhatsApp, and there is no number yet (D132).
  const help = !useFirstVersion();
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
      {help ? (
        <Group title="Help">
          <LinkRow
            icon={MessageCircle}
            label="Answers, and how to reach us"
            onPress={() => router.push('/profile/help' as Href)}
            testID="profile-help"
          />
        </Group>
      ) : null}
      <CafesAndCommunities />
      <View style={styles.field}>
        <Group
          title="Your data"
          note={`Deleting takes your account, punch cards${AND_REWARDS} out of sight at once. After 30 days they are erased for good.`}
        >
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
            onPress={() => void openLegal('terms')}
            divider
            testID="profile-terms"
          />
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

/** Sign out, with a check first (7.11). */
function SignOut() {
  const router = useRouter();
  const { signOut } = useAuth();
  // `ask` opens the check, for the board preview of 7.11.
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const [asking, setAsking] = useState(ask === 'signOut');
  const [signingOut, setSigningOut] = useState(false);

  async function onSignOut() {
    setSigningOut(true);
    await signOut();
    forgetPageChanges();
    setAsking(false);
    router.dismissTo('/explore' as Href);
  }
  return (
    <>
      <Button
        testID="sign-out"
        variant="secondary"
        size="compact"
        label={signingOut ? 'Signing out' : 'Sign out'}
        onPress={() => setAsking(true)}
        disabled={signingOut}
      />
      <AskSheet
        visible={asking}
        title="Sign out?"
        onClose={() => setAsking(false)}
        testID="sign-out-sheet"
      >
        <Body small>
          {`Your punches${AND_REWARDS} are kept with your account. You cannot show your card until you sign in again.`}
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

/** Google and Apple: which are connected, and the way to add the other one. */
function SignIns() {
  const router = useRouter();
  const { loaded, retry } = useSignIns();
  if (loaded.status === 'loading') return <SignInsPartOutline />;
  if (loaded.status === 'error') {
    return (
      <Group title="Sign-in">
        <View style={styles.unready}>
          <ReadState status="error" outline={null} part onRetry={retry} />
        </View>
      </Group>
    );
  }
  // Nothing to show for the hidden test login, which has neither.
  if (!loaded.data || loaded.data.testLogin) return null;
  const { methods } = loaded.data;
  const more = missingProviders(methods).length > 0;
  return (
    <Group
      title="Sign-in"
      note={more ? 'With a second one you can still get in if you lose the first.' : undefined}
      testID="profile-sign-ins"
    >
      <SignInRows methods={methods} divider={more} />
      {more ? (
        <LinkRow
          icon={Plus}
          label="Add another sign-in"
          onPress={() => router.push('/profile/sign-ins' as Href)}
          testID="profile-add-sign-in"
        />
      ) : null}
    </Group>
  );
}

/**
 * Owners only (7.4): Manage café, one row for each live café they own. A café that is not open yet
 * has only its counter phone to set up. Asked when Profile opens, so Home asks nothing for them.
 */
function YourCafeCard() {
  const router = useRouter();
  const owned = useOwnedCafes();
  const counters = useCounterCafes();
  const managed = owned.status === 'ready' ? (owned.data ?? []) : [];
  const notOpen = (counters.status === 'ready' ? (counters.data ?? []) : []).filter(
    (cafe) => owned.status === 'ready' && !managed.some((m) => m.id === cafe.id),
  );
  const rows = [
    ...managed.map((cafe) => ({ cafe, path: '/owner/[cafeId]', label: `Manage ${cafe.name}` })),
    ...notOpen.map((cafe) => ({
      cafe,
      path: '/owner/[cafeId]/counter',
      label: `Counter phone for ${cafe.name}`,
    })),
  ];
  if (rows.length === 0) return null;
  return (
    <Group title="Your café" testID="profile-counter">
      {rows.map(({ cafe, path, label }, i) => (
        <LinkRow
          key={cafe.id}
          testID={`profile-manage-${cafe.id}`}
          icon={path === '/owner/[cafeId]' ? Store : Smartphone}
          label={label}
          onPress={() =>
            router.push({ pathname: path, params: { cafeId: cafe.id } } as unknown as Href)
          }
          divider={i < rows.length - 1}
        />
      ))}
    </Group>
  );
}

/** The two things that start with a code: a role from the Commotion team, and the counter phone. */
function CafesAndCommunities() {
  const router = useRouter();
  return (
    <Group title="For cafés and communities">
      <LinkRow
        icon={KeyRound}
        label="Type a code from the Commotion team"
        onPress={() => router.push('/l' as Href)}
        divider
        testID="profile-link-code"
      />
      <LinkRow
        icon={Smartphone}
        label="Make this a café's counter phone"
        onPress={() => router.push('/counter-setup' as Href)}
        testID="profile-counter-setup"
      />
    </Group>
  );
}

const PHOTO = 72;

export const styles = StyleSheet.create({
  ways: { gap: space[3] },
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
});
