// Submit your community (12.17): its name, kind, About, a link that shows the group is real, roughly
// how many people and how often. What was typed stays as a draft when it closes, and when it could
// not be sent. A refused field turns red with the reason under it and scrolls into view.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';

import {
  COMMUNITY_TAGS,
  REQUEST_OFTEN,
  REQUEST_PEOPLE,
  type CommunityRequestInput,
} from '../../data';
import { CONTACT_REFUSED, WORDS_REFUSED } from '../../lib/pageRefusal';
import { space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Field, Input, OrganiserScreen } from '../organiser/parts';
import { Button, FilterChip, Text } from '../ui';
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';

export const NAME_MAX = 60;
export const ABOUT_MAX = 400;
const LINK_MAX = 300;

export const EMPTY_REQUEST: CommunityRequestInput = {
  name: '',
  kind: '',
  about: '',
  link: '',
  people: '',
  often: '',
};

const FIELD_ERRORS: Record<string, { field: 'name' | 'link'; text: string }> = {
  name_taken: { field: 'name', text: 'A community already has this name' },
  bad_link: { field: 'link', text: 'Use an Instagram or WhatsApp group link' },
};

/** What a refusal that is about no field says, over the button. */
function sendError(reason: string): string {
  switch (reason) {
    case 'already_organiser':
      return 'You already organise a community. The Commotion team adds a second one for you.';
    case 'not_allowed':
      return 'You cannot send another request.';
    case 'words':
      return WORDS_REFUSED;
    case 'contact':
      return CONTACT_REFUSED;
    case 'signed_out':
      return 'You are signed out. Sign in and try again.';
    case 'day':
      return ENOUGH_FOR_TODAY;
    default:
      return 'Could not send. Try again';
  }
}

export function SubmitCommunityView({
  start,
  sending,
  error,
  onChange,
  onClose,
  onSend,
}: {
  /** The draft, or what was sent before (Send again). */
  start: CommunityRequestInput;
  sending: boolean;
  /** Why the last try was refused, in the server's word. */
  error: string | null;
  onChange: (input: CommunityRequestInput) => void;
  onClose: () => void;
  onSend: (input: CommunityRequestInput) => void;
}) {
  const [input, setInput] = useState(start);
  /** The refusal the person has already answered by changing that field. */
  const [answered, setAnswered] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef({ name: 0, link: 0 });
  const wrong = error && error !== answered ? FIELD_ERRORS[error] : undefined;
  const wrongField = error ? FIELD_ERRORS[error]?.field : undefined;

  // The field may be a screen above the button.
  useEffect(() => {
    if (wrongField) scroll.current?.scrollTo({ y: tops.current[wrongField], animated: false });
  }, [wrongField]);

  const set = (key: keyof CommunityRequestInput) => (value: string) => {
    const next = { ...input, [key]: value };
    if (wrong?.field === key) setAnswered(error);
    setInput(next);
    onChange(next);
  };
  const filled = Object.values(input).every((value) => value.trim() !== '');
  const send = () => {
    setAnswered(null);
    onSend(input);
  };

  return (
    <OrganiserScreen
      testID="submit-community-form"
      scrollRef={scroll}
      top={{ onBack: onClose, close: true, title: 'Submit your community' }}
    >
      <Text variant="small" color="textMuted">
        The Commotion team reads every request and answers within 7 days.
      </Text>
      <View onLayout={(e) => (tops.current.name = e.nativeEvent.layout.y)}>
        <Field
          label="Community name"
          help="The name is fixed once it is approved."
          error={wrong?.field === 'name' ? wrong.text : null}
        >
          <Input
            value={input.name}
            onChange={set('name')}
            label="Community name"
            max={NAME_MAX}
            invalid={wrong?.field === 'name'}
            testID="ask-name"
          />
        </Field>
      </View>
      <Choices
        label="What kind"
        options={COMMUNITY_TAGS}
        value={input.kind}
        onChange={set('kind')}
        testID="ask-kind"
      />
      <Field label="About" right={`${input.about.length} of ${ABOUT_MAX}`}>
        <Input
          value={input.about}
          onChange={set('about')}
          label="About"
          max={ABOUT_MAX}
          lines={5}
          testID="ask-about"
        />
      </Field>
      <View onLayout={(e) => (tops.current.link = e.nativeEvent.layout.y)}>
        <Field
          label="Instagram or WhatsApp group link"
          help="So the team can see the group is real."
          error={wrong?.field === 'link' ? wrong.text : null}
        >
          <Input
            value={input.link}
            onChange={set('link')}
            label="Instagram or WhatsApp group link"
            max={LINK_MAX}
            keyboard="url"
            invalid={wrong?.field === 'link'}
            testID="ask-link"
          />
        </Field>
      </View>
      <Choices
        label="Roughly how many people"
        options={REQUEST_PEOPLE}
        value={input.people}
        onChange={set('people')}
        testID="ask-people"
      />
      <Choices
        label="How often you meet"
        options={REQUEST_OFTEN}
        value={input.often}
        onChange={set('often')}
        testID="ask-often"
      />
      <Text variant="small" color="textMuted">
        Listing a community is free. It is never paid for.
      </Text>
      {error && !FIELD_ERRORS[error] && !sending ? (
        <ErrorLine text={sendError(error)} testID="ask-error" />
      ) : null}
      <Button
        label="Send for approval"
        disabled={!filled || sending}
        onPress={send}
        testID="ask-send"
      />
    </OrganiserScreen>
  );
}

/** One of a few, as chips that wrap. */
/** Also drawn, with nothing chosen, while the draft is read. */
export function Choices({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange?: (value: string) => void;
  testID?: string;
}): ReactNode {
  return (
    <View style={styles.choices}>
      <Text variant="small" weight="semibold">
        {label}
      </Text>
      <View style={styles.chips} accessibilityLabel={label}>
        {options.map((option) => (
          <FilterChip
            key={option}
            label={option}
            selected={option === value}
            onPress={() => onChange?.(option)}
            testID={testID ? `${testID}-${option}` : undefined}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: space[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
