// Settings (7.3), and the café owner's variant (7.4), opened by the gear on Your page. Rows, not
// boxes. A switch changes at once; the name has its own Save. The first version leaves out Help,
// the push switches wait for pushes, and hiding from the leaderboard waits for the leaderboard
// (lib/firstVersion.ts). No phone number and no email show here.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  Ban,
  BellOff,
  Check,
  ChevronDown,
  Download,
  FileText,
  Key,
  MessageCircle,
  RectangleEllipsis,
  Smartphone,
  Store,
  Trash2,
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
} from '../components/outlines/account';
import { SignInGate } from '../components/SignInGate';
import { ReadFailed } from '../components/states';
import {
  Body,
  Button,
  Heading,
  Icon,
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
  useVerification,
  type AccountSettings,
  type NoticeSwitch,
  type Retryable,
} from '../data';
import { useAuth } from '../lib/auth';
import { useBackName } from '../lib/backName';
import { inExpoGo } from '../lib/expoGo';
import { LEADERBOARD_SHOWN, PUSHES_WORK, useFirstVersion } from '../lib/firstVersion';
import { forgetPageChanges } from '../lib/pageChanges';
import { WORDS_REFUSED } from '../lib/pageRefusal';
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX,
  useProfile,
  type Profile,
  type ProfilePatch,
  type ProfileSaved,
} from '../lib/profile';
import { missingProviders } from '../lib/signInMethods';
import { AND_REWARDS } from '../lib/xpWords';
import { borderWidth, colors, radii, space, tapTarget } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const signedOut = status === 'signedOut';
  const backTo = useBackName(signedOut ? 'Explore' : 'Your page');
  return (
    <FormScreen
      testID="profile"
      backTo={backTo}
      street
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace((signedOut ? '/explore' : '/profile/page') as Href)
      }
    >
      <Heading accessibilityRole="header">Settings</Heading>
      <SignInGate title="Sign in to see your settings" next="/profile" outline={<ProfileOutline />}>
        <ProfileForm />
      </SignInGate>
      {signedOut ? <SignedOutRows /> : null}
    </FormScreen>
  );
}

/** Without an account: Help, the two things that start with a code, and the terms. */
function SignedOutRows() {
  return (
    <>
      <HelpRows />
      <CafesAndCommunities />
      <View>
        <TermsRow />
      </View>
    </>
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
  // One read for the area and the notification switches.
  const account = useAccountSettings();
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
      <VerifyRow loaded={checked} />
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
      </View>
      {settings ? <HomeArea settings={settings} /> : null}
      {account.loaded.status === 'loading' ? <HomeAreaOutline /> : null}
      <YourCafeCard />
      {/* The push switches, once there are pushes to switch (D111). */}
      {inExpoGo() ? <NoPushesHere /> : PUSHES_WORK ? <Notifications {...account} /> : null}
      <Others profile={profile} save={save} />
      <HelpRows />
      <CafesAndCommunities />
      <YourData />
      <SignOut />
    </View>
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
      <Text variant="small" weight="semibold">
        Home area
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Home area, ${settings.area}`}
        onPress={() => setPicking(true)}
        style={[styles.box, styles.input]}
        testID="profile-area"
      >
        <Text style={styles.flex}>{settings.area}</Text>
        <Icon icon={ChevronDown} size="inline" />
      </PressableScale>
      <Body small color="textMuted">
        Used for cafés near you when location is off.
      </Body>
      {failed ? <ErrorLine text={NOT_SAVED} /> : null}
      <AskSheet
        visible={picking}
        title="Home area"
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

/** What others see. Each switch saves at once, and goes back if it fails. */
function Others({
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
  const router = useRouter();
  return (
    <View style={styles.field}>
      <Group title="What others see">
        {LEADERBOARD_SHOWN ? (
          <ToggleRow
            testID="toggle-hide-boards"
            label="Hide me from the leaderboard"
            help={'You keep earning XP. Others see "A Commotion member".'}
            value={shown.hidden_from_boards}
            onValueChange={(on) => void change({ hidden_from_boards: on })}
            divider
          />
        ) : null}
        <ToggleRow
          testID="toggle-show-name"
          label="Show my name in communities"
          help="In member lists and under Going"
          value={shown.show_name}
          onValueChange={(on) => void change({ show_name: on })}
          divider
        />
        <LinkRow
          icon={Ban}
          label="People you blocked"
          onPress={() => router.push('/profile/blocked' as Href)}
          testID="profile-blocked"
        />
      </Group>
      {failed ? <ErrorLine text={NOT_SAVED} testID="switch-error" /> : null}
    </View>
  );
}

const SWITCH_ROWS: Record<NoticeSwitch, { label: string; help: string }> = {
  punches: { label: 'Punches added', help: 'After each visit' },
  rewards: { label: 'Reward ready', help: 'When a card is full' },
  challenges: { label: 'Challenges', help: 'New and completed challenges' },
  events: { label: 'Your events', help: 'Reminders, changes and waitlist places' },
  hangouts: { label: 'Your hangouts', help: 'Who asks, who is coming, and the chat' },
  friend_hangouts: { label: "Friends' hangouts", help: 'When a friend starts one' },
  season: { label: 'Season updates', help: 'Your position and season ending' },
};
const shownSwitches = () =>
  NOTICE_SWITCHES.filter(
    (which) => LEADERBOARD_SHOWN || (which !== 'challenges' && which !== 'season'),
  );

/** On an iPhone in Expo Go, for testing only (expoGo.ts). */
const NoPushesHere = () => (
  <Group title="Notifications" testID="notices-expo-go">
    <Body color="textMuted" style={styles.unready}>
      Notifications need the real app. None come to this phone from Expo Go.
    </Body>
  </Group>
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
        {phoneAllows ? null : (
          <LinkRow
            icon={BellOff}
            label="Off for Commotion on this phone. Open phone settings"
            onPress={() => run(accountData().turnOnNotifications())}
            divider
            testID="phone-settings"
          />
        )}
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
      {failed ? <ErrorLine text={NOT_SAVED} /> : null}
    </View>
  );
}

function HelpRows() {
  const router = useRouter();
  // Answered on WhatsApp, and there is no number yet (D132).
  if (useFirstVersion()) return null;
  return (
    <Group title="Help">
      <LinkRow
        icon={MessageCircle}
        label="Answers, and how to reach us"
        onPress={() => router.push('/profile/help' as Href)}
        testID="profile-help"
      />
    </Group>
  );
}

function TermsRow({ divider = false }: { divider?: boolean }) {
  return (
    <LinkRow
      icon={FileText}
      label="Terms and privacy policy"
      onPress={() => void openLegal('terms')}
      divider={divider}
      testID="profile-terms"
    />
  );
}

/** Another sign-in, the person's data and the end of the account. */
function YourData() {
  const router = useRouter();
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
    <View style={styles.field}>
      <Group
        title="Your data"
        note={`Deleting takes your account, punch cards${AND_REWARDS} out of sight at once. After 30 days they are erased for good.`}
      >
        <AddSignInRow />
        <LinkRow
          icon={Download}
          label="Export my data"
          onPress={() => void exportData()}
          divider
          testID="profile-export"
        />
        <TermsRow divider />
        <LinkRow
          icon={Trash2}
          label="Delete my data and account"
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
            size="compact"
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
 * The way to add Google or Apple, while one is missing. Which are connected shows behind it, with no
 * address. Nothing for the hidden test login, which has neither.
 */
function AddSignInRow() {
  const router = useRouter();
  const { loaded, retry } = useSignIns();
  if (loaded.status === 'loading') return null;
  if (loaded.status === 'error') {
    return (
      <View style={styles.unready}>
        <ReadState status="error" outline={null} part onRetry={retry} />
      </View>
    );
  }
  const signIns = loaded.data;
  if (!signIns || signIns.testLogin || missingProviders(signIns.methods).length === 0) return null;
  return (
    <LinkRow
      icon={Key}
      label="Add another sign-in"
      onPress={() => router.push('/profile/sign-ins' as Href)}
      divider
      testID="profile-add-sign-in"
    />
  );
}

/**
 * Owners only (7.4): Manage café, one row for each live café they own. A café that is not open yet
 * has only its counter phone to set up. Asked when Settings opens, so Home asks nothing for them.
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
        icon={RectangleEllipsis}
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

export const styles = StyleSheet.create({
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
    minHeight: 56,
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
