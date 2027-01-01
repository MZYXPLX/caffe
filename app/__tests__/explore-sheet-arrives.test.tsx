// The phone can say that the café's sheet is laid out before React has tidied up after the picture without it. The
// sheet's lines then have to stay: they went away again once, and an empty sheet was left.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import ExploreScreen from '../src/app/(tabs)/explore';
import type { CafeSheet } from '../src/components/cafe/CafeSheet';
import type { CafeStage } from '../src/components/cafe/surface/CafeStage';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ navigate: jest.fn(), push: jest.fn(), canGoBack: () => true }),
    useLocalSearchParams: () => ({}),
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    useIsFocused: () => true,
    usePathname: () => '/explore',
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    Redirect: () => null,
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

/** The sheet, laid out in the same moment as it is put in. */
jest.mock('../src/components/cafe/CafeSheet', () => {
  const { useLayoutEffect } = jest.requireActual<typeof import('react')>('react');
  const actual = jest.requireActual('../src/components/cafe/CafeSheet');
  const Sheet = actual.CafeSheet as typeof CafeSheet;
  return {
    ...actual,
    CafeSheet: (props: ComponentProps<typeof CafeSheet>) => {
      useLayoutEffect(() => {
        const layout = { x: 0, y: 0, width: 358, height: 289 };
        props.onLayout?.({ nativeEvent: { layout } } as never);
        // Once, as the phone does.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <Sheet {...props} />;
    },
  };
});
let mockArrived: SharedValue<number> | undefined;
jest.mock('../src/components/cafe/surface/CafeStage', () => {
  const actual = jest.requireActual('../src/components/cafe/surface/CafeStage');
  const Stage = actual.CafeStage as typeof CafeStage;
  return {
    ...actual,
    CafeStage: (props: ComponentProps<typeof CafeStage>) => {
      mockArrived = props.arrived;
      return <Stage {...props} />;
    },
  };
});

const isHut = (one: { props: { testID?: string } }) => /^hut-/.test(one.props.testID ?? '');

it('keeps the lines of a sheet that is laid out at once, also of the next café', async () => {
  await openBoard('5.1 Explore, the map');
  await render(<ExploreScreen />);
  await act(async () => {});
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { y: 120, width: 390, height: 560 } },
  });
  await act(async () => {});
  expect(mockArrived?.value).toBe(0);

  // A café on the map: the card names the one in front too.
  const press = (name: RegExp) =>
    fireEvent.press(
      screen
        .getAllByRole('button', { name })
        .sort((a, b) => Number(isHut(b)) - Number(isHut(a)))[0]!,
    );
  await press(/^Grove Coffee, your card/);
  expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
  await waitFor(() => expect(mockArrived?.value).toBe(1));

  await press(/^Back to the map/);
  // To the front first, then its sheet.
  await press(/^Juniper, /);
  await press(/^Juniper, /);
  expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
  await waitFor(() => expect(mockArrived?.value).toBe(1));
});
