// A new link to a picture whose link has run out: a list that was read a while ago, scrolled further.
// The server looks each time whether this person may still see the picture. Many rows ask at the same
// moment, so what is asked within a blink goes as one request.
import { storedFile } from '../lib/pictures';
import { getSupabase } from '../lib/supabase';

const LINK_SECONDS = 60;
const TOGETHER_MS = 30;

type Answer = (uri: string | null) => void;
const asked = new Map<string, Map<string, Answer[]>>();

async function ask(bucket: string): Promise<void> {
  const answers = asked.get(bucket)!;
  asked.delete(bucket);
  let links = new Map<string | null, string | null>();
  try {
    const { data } = await getSupabase()
      .storage.from(bucket)
      .createSignedUrls([...answers.keys()], LINK_SECONDS);
    links = new Map(data?.map((one) => [one.path, one.signedUrl]));
  } catch {
    // No internet: the initials or the marked place show, and the next read tries again.
  }
  answers.forEach((tell, path) => tell.forEach((call) => call(links.get(path) || null)));
}

/** Null where there is none: not a file of ours, not to be seen any more, or no internet. */
export function newPictureLink(uri: string): Promise<string | null> {
  const file = storedFile(uri);
  if (!file) return Promise.resolve(null);
  return new Promise((done) => {
    let bucket = asked.get(file.bucket);
    if (!bucket) {
      bucket = new Map();
      asked.set(file.bucket, bucket);
      setTimeout(() => void ask(file.bucket), TOGETHER_MS);
    }
    bucket.set(file.path, [...(bucket.get(file.path) ?? []), done]);
  });
}
