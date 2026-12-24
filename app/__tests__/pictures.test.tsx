// Pictures from a link: a new link to the same file asks for nothing again, a link that has run out
// leaves no empty circle, faces are never written to the phone, and what older versions left there goes.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform, View } from 'react-native';

import { PersonCircle } from '../src/components/friends/parts';
import { Picture } from '../src/components/ui';
import { emptyOldPictures, oldPictureFolder } from '../src/lib/oldPictures';
import { clearPictures, storedFile } from '../src/lib/pictures';
import { removeSecureItem } from '../src/lib/secureStorage';

const mockLinks = jest.fn();
jest.mock('../src/lib/supabase', () => ({
  ...jest.requireActual('../src/lib/supabase'),
  getSupabase: () => ({
    storage: { from: (bucket: string) => ({ createSignedUrls: mockLinks.bind(null, bucket) }) },
  }),
}));

const link = (file: string, token: number, bucket = 'person-photos') =>
  `https://project.test/storage/v1/object/sign/${bucket}/${file}?token=${token}`;
const source = () => screen.getByTestId('one').props.source;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 60)));

beforeEach(() => {
  clearPictures();
  mockLinks.mockReset().mockResolvedValue({ data: [] });
});

it('asks once for each person, however many links there have been', async () => {
  const people = Array.from({ length: 40 }, (_, i) => `person-${i}/face.jpg`);
  // Android's memory goes by the address: another address is another download.
  const asked = new Set<string>();
  const draw = async (token: number) => {
    const list = await render(
      <View testID="list">
        {people.map((file) => (
          <PersonCircle key={file} person={{ initials: 'AB', photo: link(file, token) }} />
        ))}
      </View>,
    );
    JSON.stringify(list.toJSON(), (key, value) => {
      if (key === 'source') asked.add(value.uri);
      return value;
    });
    await list.unmount();
  };
  await draw(1);
  expect(asked.size).toBe(40);
  // The list is opened again, after the links of a minute ago ran out.
  await draw(2);
  await draw(3);
  expect(asked.size).toBe(40);
});

it('keeps the picture under a new link, and shows another file at once', async () => {
  const view = await render(<Picture uri={link('a/1.jpg', 1)} testID="one" />);
  expect(source()).toMatchObject({ uri: link('a/1.jpg', 1), cacheKey: 'person-photos/a/1.jpg' });
  await view.rerender(<Picture uri={link('a/1.jpg', 2)} testID="one" />);
  expect(source().uri).toBe(link('a/1.jpg', 1));
  await view.rerender(<Picture uri={link('a/2.jpg', 1)} testID="one" />);
  expect(source().uri).toBe(link('a/2.jpg', 1));
});

it('goes on to the newest link, then asks for one, and only then gives up', async () => {
  const gone = jest.fn();
  const view = await render(<Picture uri={link('b/1.jpg', 1)} onGone={gone} testID="one" />);
  await view.rerender(<Picture uri={link('b/1.jpg', 2)} onGone={gone} testID="one" />);
  // Not in memory any more, and the first link has run out.
  await fireEvent(screen.getByTestId('one'), 'error');
  expect(source().uri).toBe(link('b/1.jpg', 2));
  expect(mockLinks).not.toHaveBeenCalled();

  mockLinks.mockResolvedValue({ data: [{ path: 'b/1.jpg', signedUrl: link('b/1.jpg', 3) }] });
  await fireEvent(screen.getByTestId('one'), 'error');
  await settle();
  expect(mockLinks).toHaveBeenCalledWith('person-photos', ['b/1.jpg'], 60);
  expect(source().uri).toBe(link('b/1.jpg', 3));
  expect(gone).not.toHaveBeenCalled();

  await fireEvent(screen.getByTestId('one'), 'error');
  await settle();
  expect(mockLinks).toHaveBeenCalledTimes(1);
  expect(gone).toHaveBeenCalledTimes(1);
});

it('keeps people in memory only, and lets a community stay on the phone', async () => {
  const view = await render(<Picture uri={link('c/1.jpg', 1)} testID="one" />);
  const policy = () => screen.getByTestId('one').props.cachePolicy;
  expect(policy()).toBe('memory');
  await view.rerender(<Picture uri={link('u/p.jpg', 1, 'payment-proofs')} testID="one" />);
  expect(policy()).toBe('memory');
  await view.rerender(<Picture uri={link('m/1.jpg', 1, 'community-pictures')} testID="one" />);
  expect(policy()).toBe('memory-disk');
  await view.rerender(<Picture uri="file:///cache/picked.jpg" testID="one" />);
  expect(policy()).toBe('memory');
  expect(storedFile('file:///cache/picked.jpg')).toBeNull();
});

it('starts afresh once memory was emptied', async () => {
  const view = await render(<Picture uri={link('d/1.jpg', 1)} testID="one" />);
  await view.unmount();
  jest.mocked(Image.clearMemoryCache).mockClear();
  clearPictures();
  expect(Image.clearMemoryCache).toHaveBeenCalledTimes(1);
  await render(<Picture uri={link('d/1.jpg', 2)} testID="one" />);
  expect(source().uri).toBe(link('d/1.jpg', 2));
});

describe('what older versions left on the phone', () => {
  const was = Platform.OS;
  const on = (os: typeof Platform.OS) => (Platform.OS = os);
  const put = (...parts: string[]) => {
    const file = new File(Paths.cache, ...parts);
    file.create();
    return file;
  };
  beforeEach(() => removeSecureItem('caffe.oldPicturesGone'));
  afterEach(() => void on(was));

  it('goes once, and nothing beside it does', async () => {
    on('android');
    const face = put('image_cache', 'v2.ols100.1', '12', 'face.cnt');
    const beside = [
      put('image_cache_other', 'a'),
      put('chat-photos', 'chat', 'm.jpg'),
      put('image_manager_disk_cache', 'mark.0'),
      put('http-cache', 'journal'),
    ];
    await emptyOldPictures();
    expect(face.exists).toBe(false);
    beside.forEach((file) => expect(file.exists).toBe(true));
    const later = put('image_cache', 'later.cnt');
    await emptyOldPictures();
    expect(later.exists).toBe(true);
  });

  it('is one exact folder on each phone', () => {
    const uri = (folder: Directory | null) => folder?.uri.replace(/\/$/, '');
    on('android');
    expect(uri(oldPictureFolder())).toBe('file:///cache/image_cache');
    on('ios');
    // Without the app's id there is no telling which folder it is.
    expect(oldPictureFolder()).toBeNull();
    const config = Constants.expoConfig as { ios?: object };
    config.ios = { bundleIdentifier: 'app.example.test' };
    expect(uri(oldPictureFolder())).toBe('file:///cache/app.example.test/fsCachedData');
    delete config.ios;
    on('web');
    expect(oldPictureFolder()).toBeNull();
  });
});
