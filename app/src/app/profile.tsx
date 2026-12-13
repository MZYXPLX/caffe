// Profile basics (M2b): name, the two privacy switches and sign out. Photo, home area,
// notifications and account deletion come in M11.
import { useRouter, type Href } from 'expo-router';
import { CircleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormScreen } from '../components/FormScreen';
import { SignInGate } from '../components/SignInGate';
import { Body, Button, Card, Icon, Text, TextField, ToggleRow } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatE164 } from '../lib/phone';
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX,
  useProfile,
  type Profile,
  type ProfilePatch,
} from '../lib/profile';
import { colors, space } from '../theme';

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
        helper="Shown in communities only if you turn on Show my name."
      />

      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          Mobile number
        </Text>
        <Text tabular testID="profile-phone">
          {phone ? formatE164(phone) : ''}
        </Text>
      </View>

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
          help={'You keep earning XP. Others see "A Caffe member".'}
          value={draft.hidden_from_boards}
          onValueChange={(v) => {
            setDraft((d) => ({ ...d, hidden_from_boards: v }));
            setMessage(null);
          }}
        />
      </Card>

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

function ErrorLine({ text }: { text: string }) {
  return (
    <View style={styles.error} accessible accessibilityRole="alert" accessibilityLabel={text}>
      <Icon icon={CircleAlert} size="small" color="danger" />
      <Text variant="small" color="danger" style={styles.errorText}>
        {text}
      </Text>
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
  error: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  errorText: {
    flex: 1,
  },
});
