// A low phone (360 by 640) and large text, piece 7: what gives way so that the words stay in view, and the
// line over the buttons that says the page goes on.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import AskLocation from '../src/app/ask-location';
import AskNotifications from '../src/app/ask-notifications';
import { useFootLine } from '../src/components/FootLine';
import { ScreenScroll } from '../src/components/ScreenScroll';
import { rewardStreet } from '../src/components/wallet/RewardReady';

const low = { width: 360, height: 640, scale: 2, fontScale: 1 };
const drawn = { width: 390, height: 844, scale: 3, fontScale: 1 };
let mockWindow = low;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ canGoBack: () => true, back: () => {}, replace: () => {} }),
  useNavigation: () => ({}),
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-router/react-navigation', () => ({
  ...jest.requireActual('expo-router/react-navigation'),
  useRoute: () => ({ key: 'ask' }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const phone = (size: typeof low, fontScale = 1) => {
  mockWindow = { ...size, fontScale };
};
const hidden = { includeHiddenElements: true };
const street = () => screen.queryByLabelText('Three cafés lit up on the night map');

describe('Ask for location (18.1)', () => {
  it('has a lower street on a low phone, and the board’s on the phone it is drawn on', async () => {
    phone(drawn);
    await render(<AskLocation />);
    expect(StyleSheet.flatten(street()?.props.style).height).toBe(287);
    phone(low);
    await render(<AskLocation />);
    expect(StyleSheet.flatten(street()?.props.style).height).toBe(146);
    expect(
      screen.getByText('Without it, the map starts with the best ranked café.'),
    ).toBeOnTheScreen();
  });

  it('has no street with large text on a low phone', async () => {
    phone(low, 2);
    await render(<AskLocation />);
    expect(street()).toBeNull();
    phone(drawn, 2);
    await render(<AskLocation />);
    expect(street()).toBeOnTheScreen();
  });
});

describe('Ask for notifications (18.3)', () => {
  const examples = () =>
    [/Your reward is ready/, /Margin Notes at/, /punches at Grove/].filter((words) =>
      screen.queryByText(words, hidden),
    ).length;

  it('has two examples on a low phone, so that what we send is in view', async () => {
    phone(low);
    await render(<AskNotifications />);
    expect(examples()).toBe(2);
    expect(screen.getByText('No adverts, ever.')).toBeOnTheScreen();
    phone(drawn);
    await render(<AskNotifications />);
    expect(examples()).toBe(3);
  });
});

describe('the line over the buttons', () => {
  function Page() {
    const { measure, line } = useFootLine();
    return (
      <>
        <ScreenScroll {...measure} testID="page">
          <Text>Words</Text>
        </ScreenScroll>
        <View>{line}</View>
      </>
    );
  }
  const measured = async (page: number, room: number) => {
    await fireEvent(screen.getByTestId('page'), 'layout', {
      nativeEvent: { layout: { width: 360, height: room } },
    });
    await fireEvent(screen.getByTestId('page'), 'contentSizeChange', 360, page);
  };
  const line = () => screen.queryByTestId('foot-line', hidden);

  it('is there only while there is more of the page than the screen has room for', async () => {
    phone(low);
    await render(<Page />);
    await measured(400, 440);
    expect(line()).toBeNull();
    await measured(600, 440);
    expect(line()).toBeOnTheScreen();
  });

  it('is there with large text on any phone, and not on the phones the boards are drawn on', async () => {
    phone(drawn, 2);
    await render(<Page />);
    await measured(900, 640);
    expect(line()).toBeOnTheScreen();
    phone(drawn);
    await render(<Page />);
    await measured(900, 640);
    expect(line()).toBeNull();
  });
});

describe('A reward at a chain (10.4)', () => {
  it('has the street make room for the line about the other cafés', () => {
    expect(rewardStreet(360, 640, 28).words).toBe(rewardStreet(360, 640).words - 28);
  });
});
