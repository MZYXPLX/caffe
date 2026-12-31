// The communities' own marks: one read for all of them on a screen, the initials where there is none
// or it did not come, and the new one at once after an organiser changed it.
import { act, render, screen, within } from '@testing-library/react-native';
import { View } from 'react-native';

import { CommunityMark } from '../src/components/ui';
import { readMarksAgain } from '../src/data';

const mockMarks = jest.fn();
jest.mock('../src/data/active', () => ({
  ...jest.requireActual('../src/data/active'),
  dataSource: () => ({ communities: { marks: mockMarks } }),
}));

const settle = () => act(async () => new Promise((done) => setTimeout(done, 10)));
const pictureIn = (testID: string) =>
  within(screen.getByTestId(testID)).queryByTestId('mark-picture')?.props.source ?? null;

it('reads them all once, keeps a picture under a new link, and shows a new one at once', async () => {
  mockMarks.mockResolvedValue({ a: { path: 'a1', uri: 'https://pictures.test/a1?1' } });
  await render(
    <View>
      {['a', 'b', 'a', 'c'].map((id, i) => (
        <CommunityMark key={i} id={id} name="Margin Notes" testID={`mark-${i}`} />
      ))}
      <CommunityMark name="Tuesday Boards" testID="mark-none" />
    </View>,
  );
  await settle();
  expect(mockMarks).toHaveBeenCalledTimes(1);
  expect(pictureIn('mark-0')).toEqual({ uri: 'https://pictures.test/a1?1' });
  expect(pictureIn('mark-2')).toEqual({ uri: 'https://pictures.test/a1?1' });
  // The initials are there without one, and under the picture until it has loaded.
  expect(pictureIn('mark-1')).toBeNull();
  expect(screen.getAllByText('MN')).toHaveLength(4);
  expect(screen.getAllByRole('image', { name: 'Margin Notes' })).toHaveLength(4);

  mockMarks.mockResolvedValue({ a: { path: 'a1', uri: 'https://pictures.test/a1?2' } });
  await act(async () => readMarksAgain());
  await settle();
  expect(pictureIn('mark-0')).toEqual({ uri: 'https://pictures.test/a1?1' });
  mockMarks.mockResolvedValue({ a: { path: 'a2', uri: 'https://pictures.test/a2?1' } });
  await act(async () => readMarksAgain());
  await settle();
  expect(pictureIn('mark-0')).toEqual({ uri: 'https://pictures.test/a2?1' });
  mockMarks.mockResolvedValue({});
  await act(async () => readMarksAgain());
  await settle();
  expect(pictureIn('mark-0')).toBeNull();
});

it('leaves the initials when the read fails, and does not ask again for every mark', async () => {
  mockMarks.mockReset().mockRejectedValue(new Error('no network'));
  readMarksAgain();
  await render(<CommunityMark id="a" name="Margin Notes" testID="mark-0" />);
  await settle();
  await render(<CommunityMark id="a" name="Margin Notes" testID="mark-0" />);
  await settle();
  expect(mockMarks).toHaveBeenCalledTimes(1);
  expect(pictureIn('mark-0')).toBeNull();
  expect(screen.getByText('MN')).toBeOnTheScreen();
});
