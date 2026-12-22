// Profile basics (M2b): name, the two privacy switches and sign out. Photo, home area,
// notifications and account deletion come in M11.
import { useRouter, type Href } from 'expo-router';
import { ChevronRight, Smartphone, Store, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../components/ErrorLine';
import { FormScreen } from '../components/FormScreen';
import { SignInGate } from '../components/SignInGate';
import {
  Body,
  Button,
  Card,
  Heading,
  Icon,
  Label,
  Text,
  TextField,
  ToggleRow,
} from '../components/ui';
import { focusRingStyle, useFocusRing } from '../components/ui/focus';
import { useOwnedCafes } from '../data';
import { useAuth } from '../lib/auth';
import type { OwnedCafe } from '../lib/counter';
import { useCounterSource } from '../lib/counterSource';
import { useFirstVersion } from '../lib/firstVersion';
import { formatE164 } from '../lib/phone';
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX,
  useProfile,
  type Profile,
  type ProfilePatch,
} from '../lib/profile';
import { borderWidth, colors, press, radii, space } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  return (
    <FormScreen
      testID="profile"
      title="Profile"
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
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading your profile" />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View style={styles.section}>
        <ErrorLine text="Could not load your profile. Check your connection and try again." />
        <Button variant="secondary" label="Try again" onPress={reload} />
      </View>
    );
  }
  return <ProfileEditor profile={state.profile} save={save} />;
}

function ProfileEditor({
  profile,
  save,
}: {
  profile: Profile;
  save: (patch: ProfilePatch) => Promise<boolean>;
}) {
  const router = useRouter();
  const { phone, signOut } = useAuth();
  // The two switches are about communities and the leaderboard, which the first version leaves out.
  const firstVersion = useFirstVersion();
  const [draft, setDraft] = useState({
    name: profile.display_name ?? '',
    show_name: profile.show_name,
    hidden_from_boards: profile.hidden_from_boards,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const name = cleanDisplayName(draft.name);
  const dirty =
    name !== profile.display_name ||
    draft.show_name !== profile.show_name ||
    draft.hidden_from_boards !== profile.hidden_from_boards;

  async function onSave() {
    setSaving(true);
    setMessage(null);
    const ok = await save({
      display_name: name,
      show_name: draft.show_name,
      hidden_from_boards: draft.hidden_from_boards,
    });
    setSaving(false);
    setMessage(
      ok
        ? { kind: 'saved', text: 'Saved.' }
        : { kind: 'error', text: 'Could not save. Check your connection and try again.' },
    );
  }

  async function onSignOut() {
    setSigningOut(true);
    await signOut();
    router.dismissTo('/' as Href);
  }

  return (
    <View style={styles.section}>
      <TextField
        testID="profile-name"
        label="Name"
        value={draft.name}
        onChangeText={(text) => {
          setDraft((d) => ({ ...d, name: text }));
          setMessage(null);
        }}
        placeholder="Your name"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={DISPLAY_NAME_MAX}
        helper={firstVersion ? undefined : 'Shown in communities only if you turn on Show my name.'}
      />

      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          Mobile number
        </Text>
        <Text tabular testID="profile-phone">
          {phone ? formatE164(phone) : ''}
        </Text>
      </View>

      {firstVersion ? null : (
        <Card bordered padding="compact" style={styles.toggles}>
          <ToggleRow
            testID="toggle-show-name"
            label="Show my name"
            help="Other members of your communities see your name. Off: you are counted, not named."
            value={draft.show_name}
            onValueChange={(v) => {
              setDraft((d) => ({ ...d, show_name: v }));
              setMessage(null);
            }}
            divider
          />
          <ToggleRow
            testID="toggle-hide-boards"
            label="Hide me from the leaderboard"
            help={'You keep earning XP. Others see "A Commotion member".'}
            value={draft.hidden_from_boards}
            onValueChange={(v) => {
              setDraft((d) => ({ ...d, hidden_from_boards: v }));
              setMessage(null);
            }}
          />
        </Card>
      )}

      {message ? (
        message.kind === 'error' ? (
          <ErrorLine text={message.text} />
        ) : (
          <Body small color="textMuted" accessibilityLiveRegion="polite" testID="profile-saved">
            {message.text}
          </Body>
        )
      ) : null}

      <Button
        testID="profile-save"
        label={saving ? 'Saving' : 'Save changes'}
        onPress={onSave}
        disabled={!dirty || saving}
      />
      <YourCafeCard />
      <Button
        testID="sign-out"
        variant="secondary"
        size="compact"
        label={signingOut ? 'Signing out' : 'Sign out'}
        onPress={onSignOut}
        disabled={signingOut}
      />
    </View>
  );
}

function CafeRow({
  icon,
  label,
  onPress,
  divider,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  divider?: boolean;
  testID: string;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.cafeRow,
        divider ? styles.cafeRowDivider : null,
        pressed ? { opacity: press.opacity } : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <Icon icon={icon} size="inline" />
      <Text style={styles.cafeRowText}>{label}</Text>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </Pressable>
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
  // The first version (D100) does not open Manage café, so it shows no way to it.
  const firstVersion = useFirstVersion();
  const managed = !firstVersion && owned.status === 'ready' ? (owned.data ?? []) : [];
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
    <View style={styles.cafe} testID="profile-counter">
      <Heading level="section">Your café</Heading>
      <Card bordered style={styles.cafeCard}>
        {managed.map((cafe, i) => (
          <CafeRow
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
          <CafeRow
            testID="profile-counter-setup"
            icon={Smartphone}
            label="Set up this phone as the counter"
            onPress={() => router.push('/counter-setup' as Href)}
          />
        ) : null}
      </Card>
      {cafes.length > 0 ? (
        <Label color="textMuted">
          {`You own ${names}. Make this phone the café's shared counter phone: baristas unlock it with their name and PIN.`}
        </Label>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space[6],
  },
  field: {
    gap: space[2],
  },
  toggles: {
    paddingVertical: 0,
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
  cafe: {
    gap: space[2],
  },
  cafeCard: {
    paddingVertical: 0,
    paddingHorizontal: space[4],
  },
  cafeRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.button,
  },
  cafeRowDivider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  cafeRowText: {
    flex: 1,
  },
});
