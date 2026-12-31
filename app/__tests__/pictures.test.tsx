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

describe('the small copy of a profile picture', () => {
  const PEOPLE = 'verification-pictures';
  const drawn = () => {
    const found: string[] = [];
    JSON.stringify(screen.toJSON(), (key, value) => {
      if (key === 'source') found.push(value.uri);
      return value;
    });
    return found;
  };
  const answer = (token: number) =>
    mockLinks.mockImplementation(async (bucket: string, paths: string[]) => ({
      data: paths.map((path) => ({ path, signedUrl: link(path, token, bucket) })),
    }));

  it('is all that a circle loads', async () => {
    await render(<PersonCircle person={{ initials: 'AB', photo: link('p/1/small', 1, PEOPLE) }} />);
    await settle();
    expect(drawn()).toEqual([link('p/1/small', 1, PEOPLE)]);
    expect(mockLinks).not.toHaveBeenCalled();
  });

  it('is there at once where the picture is large, and the full one comes over it', async () => {
    answer(7);
    const gone = jest.fn();
    const large = (token: number) => (
      <Picture uri={link('p/2/small', token, PEOPLE)} onGone={gone} testID="one" />
    );
    const view = await render(large(1));
    expect(drawn()).toEqual([link('p/2/small', 1, PEOPLE)]);
    await settle();
    expect(mockLinks).toHaveBeenCalledWith(PEOPLE, ['p/2/picture'], 60);
    const both = [link('p/2/small', 1, PEOPLE), link('p/2/picture', 7, PEOPLE)];
    expect(drawn()).toEqual(both);
    // A new link to the small one, a minute later, and the page opened again: both are in memory.
    await view.rerender(large(2));
    await settle();
    expect(drawn()).toEqual(both);
    await view.unmount();
    await render(large(3));
    expect(drawn()).toEqual(both);
    expect(mockLinks).toHaveBeenCalledTimes(1);
  });

  it('stays when the full one cannot be had', async () => {
    const gone = jest.fn();
    await render(<Picture uri={link('p/3/small', 1, PEOPLE)} onGone={gone} testID="one" />);
    await settle();
    expect(drawn()).toEqual([link('p/3/small', 1, PEOPLE)]);
    expect(gone).not.toHaveBeenCalled();
  });

  it('is cut where the full one is, so that a head at the top stays whole in both', async () => {
    answer(7);
    const placed = () => {
      const found: string[] = [];
      JSON.stringify(screen.toJSON(), (key, value) => {
        if (key === 'contentPosition') found.push(value);
        return value;
      });
      return found;
    };
    const view = await render(<Picture keepTop uri={link('p/6/small', 1, PEOPLE)} testID="one" />);
    await settle();
    expect(drawn()).toHaveLength(2);
    expect(placed()).toEqual(['top center', 'top center']);
    await view.rerender(<Picture uri={link('p/6/small', 1, PEOPLE)} testID="one" />);
    expect(placed()).toEqual(['center', 'center']);
  });

  it('is drawn as soon as one of the two is, whichever comes', async () => {
    answer(7);
    const seen = jest.fn();
    await render(<Picture uri={link('p/5/small', 1, PEOPLE)} onDrawn={seen} testID="one" />);
    await settle();
    const [small, full] = screen.container.queryAll(
      (one) => typeof one.props.onDisplay === 'function',
    );
    expect(seen).not.toHaveBeenCalled();
    await fireEvent(small!, 'display');
    expect(seen).toHaveBeenCalledTimes(1);
    await fireEvent(full!, 'display');
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('is not looked for where there is none: a picture from before shows as it did', async () => {
    const old = link('p/4/picture', 1, PEOPLE);
    await render(
      <View>
        <PersonCircle person={{ initials: 'AB', photo: old }} />
        <Picture uri={old} testID="one" />
      </View>,
    );
    await settle();
    expect(drawn()).toEqual([old, old]);
    expect(mockLinks).not.toHaveBeenCalled();
  });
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
