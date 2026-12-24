import { CHAT_LIMITS } from '../data/types/chats';

/** The size it is sent at: never made larger. */
export function sizeToSend(width: number, height: number): { width: number; height: number } {
  const by = Math.min(1, CHAT_LIMITS.photoSide / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * by)),
    height: Math.max(1, Math.round(height * by)),
  };
}
