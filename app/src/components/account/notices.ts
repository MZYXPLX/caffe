// How a notification draws and what it opens (7.8): its icon and colour by kind, the screen it is
// about, and the groups by day.
import type { LucideIcon } from 'lucide-react-native';
import {
  Banknote,
  Bell,
  Calendar,
  CircleDot,
  Clock,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Sparkle,
  Store,
  Target,
  Ticket,
  Undo2,
  Users,
} from 'lucide-react-native';

import type { Notice, NoticeKind, NoticeTarget } from '../../data';
import { chatPath } from '../../lib/chats';
import { hangoutPath, requestsPath } from '../../lib/hangouts';
import { clock, dayMonth, daysBetween } from '../../lib/dates';
import { cardHref, rewardHref } from '../../lib/wallet';

type Look = { icon: LucideIcon; tone: 'pink' | 'cyan' | 'white' };

/** Pink for cards, cyan for XP, white for the rest. */
export const NOTICE_LOOK: Record<NoticeKind, Look> = {
  punches: { icon: CircleDot, tone: 'pink' },
  reward_ready: { icon: Sparkle, tone: 'pink' },
  reward_ending: { icon: Clock, tone: 'pink' },
  reward_used: { icon: Sparkle, tone: 'pink' },
  visit_undone: { icon: Undo2, tone: 'pink' },
  card_here: { icon: Ticket, tone: 'pink' },
  challenge: { icon: Target, tone: 'cyan' },
  season: { icon: Clock, tone: 'cyan' },
  review_reply: { icon: MessageSquare, tone: 'white' },
  event: { icon: Calendar, tone: 'white' },
  community: { icon: Users, tone: 'white' },
  organiser: { icon: Users, tone: 'white' },
  walk_in: { icon: Users, tone: 'white' },
  hangout: { icon: MessagesSquare, tone: 'white' },
  friend_hangout: { icon: MessagesSquare, tone: 'white' },
  hangout_soon: { icon: Clock, tone: 'white' },
  hangout_message: { icon: MessageCircle, tone: 'white' },
  payment: { icon: Banknote, tone: 'white' },
  owner: { icon: Store, tone: 'white' },
  team: { icon: Bell, tone: 'white' },
  message: { icon: MessageCircle, tone: 'white' },
};

/** A bell for a kind the server has and this version of the app does not know yet. */
export const noticeLook = (kind: NoticeKind): Look => NOTICE_LOOK[kind] ?? NOTICE_LOOK.team;

const id = encodeURIComponent;

/** Null for a screen this version of the app does not have. */
export function noticeHref(target: NoticeTarget): string | null {
  switch (target.screen) {
    case 'card':
      return cardHref(target.cafeId);
    case 'reward':
      return rewardHref(target.cafeId, target.rewardId);
    case 'reviews':
      return `/explore/reviews/${id(target.cafeId)}`;
    case 'cafe':
      return `/explore/cafe/${id(target.cafeId)}`;
    case 'leaderboard':
      return '/leaderboard';
    case 'challenges':
      return '/leaderboard?show=challenges';
    case 'season':
      return `/leaderboard/result/${id(target.seasonId)}`;
    case 'event':
      return `/communities/event/${id(target.eventId)}`;
    case 'community':
      return `/communities/${id(target.communityId)}`;
    case 'communityRequest':
      return '/communities/request';
    case 'verification':
      return '/verify';
    case 'organiser':
      return `/organiser/${id(target.communityId)}`;
    case 'organiserEvent':
      return `/organiser/${id(target.communityId)}/event/${id(target.eventId)}`;
    case 'scanTickets':
      return `/organiser/${id(target.communityId)}/event/${id(target.eventId)}/scan`;
    case 'markGuests':
      return `/organiser/${id(target.communityId)}/event/${id(target.eventId)}/mark`;
    case 'joinRequests':
      return `/organiser/${id(target.communityId)}/event/${id(target.eventId)}/requests`;
    case 'payment':
      return `/communities/pay/${id(target.eventId)}`;
    case 'eventPayments':
      return `/organiser/${id(target.communityId)}/event/${id(target.eventId)}/payments`;
    case 'ownerRequest':
      return `/owner/${id(target.cafeId)}/request/${id(target.eventId)}`;
    case 'chat':
      return chatPath(target.chatId);
    case 'hangout':
      return hangoutPath(target.hangoutId);
    case 'hangoutRequests':
      return requestsPath(target.hangoutId);
    case 'ownerReviews':
      return `/owner/${id(target.cafeId)}/reviews`;
    default:
      return null;
  }
}

export type NoticeGroup = {
  label: 'Today' | 'Yesterday' | 'This week' | 'Earlier';
  items: Notice[];
};

/** Today, Yesterday, This week, then the rest of the 30 days. Empty groups are left out. */
export function groupNotices(notices: readonly Notice[], now: Date): NoticeGroup[] {
  const groups: NoticeGroup[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'This week', items: [] },
    { label: 'Earlier', items: [] },
  ];
  for (const notice of notices) {
    const days = daysBetween(new Date(notice.at), now);
    groups[days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3]!.items.push(notice);
  }
  return groups.filter((group) => group.items.length > 0);
}

/** "5:14 pm" today and yesterday, which the title over it says; "24 Oct" before. */
export function noticeTime(at: string, now: Date): string {
  const date = new Date(at);
  return daysBetween(date, now) <= 1 ? clock(date) : dayMonth(date);
}
