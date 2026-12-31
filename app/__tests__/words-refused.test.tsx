// What a person reads when the server refuses a text for a word on the team's private list (CF073).
// The review, the reply and the name have theirs in live-reviews and sign-in.
import { render, screen } from '@testing-library/react-native';

import {
  EMPTY_REQUEST,
  SubmitCommunityView,
} from '../src/components/communities/SubmitCommunityView';
import { refusalText } from '../src/components/organiser/copy';
import { refusal } from '../src/data/live/eventLife';
import { CONTACT_REFUSED, pageRefusal, WORDS_REFUSED } from '../src/lib/pageRefusal';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const REFUSED = { code: 'CF073', details: 'words' };

it('is one sentence everywhere, and does not say which word', () => {
  const { reason } = refusal(REFUSED);
  expect(reason).toBe('words');
  expect(WORDS_REFUSED).toBe('A word here is not allowed on Commotion. Change it and try again.');
  expect(pageRefusal(reason)).toBe(WORDS_REFUSED);
  // Proposing, changing and cancelling an event, an announcement and the community's page.
  expect(refusalText(reason)).toBe(WORDS_REFUSED);
});

it('shows over the button of a request for a community', async () => {
  await render(
    <SubmitCommunityView
      start={{ ...EMPTY_REQUEST, name: 'Test Sair Circle' }}
      sending={false}
      error={refusal(REFUSED).reason}
      onChange={jest.fn()}
      onClose={jest.fn()}
      onSend={jest.fn()}
    />,
  );
  expect(screen.getByText(WORDS_REFUSED)).toBeOnTheScreen();
  expect(screen.getByTestId('ask-name').props.value).toBe('Test Sair Circle');
});

it('and that its name has no number and no link', async () => {
  await render(
    <SubmitCommunityView
      start={{ ...EMPTY_REQUEST, name: 'Test Sair 0300 0000001' }}
      sending={false}
      error={refusal({ code: 'CF074', details: 'contact' }).reason}
      onChange={jest.fn()}
      onClose={jest.fn()}
      onSend={jest.fn()}
    />,
  );
  expect(screen.getByText(CONTACT_REFUSED)).toBeOnTheScreen();
});
