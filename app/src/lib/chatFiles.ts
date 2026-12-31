// The files the chats keep on the phone, and nothing else keeps: photos that were opened, and photos
// that wait to be sent. All of it goes at sign-out (savedReads.ts), so nothing private stays. On web,
// a dev and staging preview only, nothing is kept.
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const onPhone = Platform.OS !== 'web';

/** What was opened, a folder for each chat. The phone may empty it when it needs room. */
const seen = () => new Directory(Paths.cache, 'chat-photos');
const seenIn = (chatId: string) => new Directory(seen(), nameOf(chatId));
/** What waits to be sent: it must still be there after the app was closed. */
const waiting = () => new Directory(Paths.document, 'chat-waiting');

/** An id as a name of a file or folder. */
const nameOf = (id: string) => id.replace(/[^A-Za-z0-9._-]/g, '_');

function ready(folder: Directory): Directory {
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return folder;
}

/** A message's photo from the phone, or from the address `link` gives. Null when there is neither. */
export async function keptPhoto(
  chatId: string,
  messageId: string,
  link: () => Promise<string | null>,
): Promise<string | null> {
  if (!onPhone) return link();
  const file = new File(ready(seenIn(chatId)), `${nameOf(messageId)}.jpg`);
  if (file.exists) return file.uri;
  const url = await link();
  if (!url) return null;
  try {
    return (await File.downloadFileAsync(url, file)).uri;
  } catch (error) {
    // Half a photo must not be taken for the whole one.
    if (file.exists) file.delete();
    throw error;
  }
}

/** The photos sent from this phone in the simulated world: it has no storage to get them back from. */
const sent = () => new Directory(Paths.cache, 'chat-sent');
export async function keepSentPhoto(id: string, uri: string): Promise<void> {
  if (!onPhone) return;
  const file = new File(ready(sent()), nameOf(id));
  if (!file.exists) file.create();
  await file.write(await new File(uri).bytes());
}
export function sentPhoto(id: string): string | null {
  if (!onPhone) return null;
  const file = new File(sent(), nameOf(id));
  return file.exists ? file.uri : null;
}

/** A message whose photo was deleted, hidden or removed: the copy on the phone goes too. */
export function dropPhoto(chatId: string, messageId: string): void {
  if (!onPhone) return;
  try {
    const file = new File(seenIn(chatId), `${nameOf(messageId)}.jpg`);
    if (file.exists) file.delete();
  } catch {
    // It goes at sign-out.
  }
}

/** The photos of every other chat go: one that closed, or that this person is no longer in. */
export function keepPhotosOf(chatIds: string[]): void {
  if (!onPhone) return;
  const kept = new Set(chatIds.map(nameOf));
  try {
    const folder = seen();
    if (!folder.exists) return;
    for (const chat of folder.list()) if (!kept.has(chat.name)) chat.delete();
  } catch {
    // They go at the next look at the list, or at sign-out.
  }
}

export async function keepWaitingPhoto(clientId: string, bytes: Uint8Array): Promise<string> {
  if (!onPhone) return URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
  const file = new File(ready(waiting()), `${nameOf(clientId)}.jpg`);
  if (!file.exists) file.create();
  await file.write(bytes);
  return file.uri;
}

/** Where that photo is now, or null when it is not there. */
export function waitingPhoto(clientId: string): string | null {
  if (!onPhone) return null;
  const file = new File(waiting(), `${nameOf(clientId)}.jpg`);
  return file.exists ? file.uri : null;
}

export function dropWaitingPhoto(uri: string): void {
  if (!onPhone || !uri.startsWith('file:')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // It goes at sign-out.
  }
}

export function clearChatFiles(): void {
  if (!onPhone) return;
  for (const folder of [seen, sent, waiting]) {
    try {
      const now = folder();
      if (now.exists) now.delete();
    } catch {
      // The other folders still go.
    }
  }
}
