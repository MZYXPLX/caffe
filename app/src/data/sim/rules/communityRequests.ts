// Asking for a community (12.17 to 12.21), as the server does it: one request at a time, only from
// someone who organises nothing, and the Commotion team answers.
import type { CommunityRequest, CommunityRequestInput } from '../../types';
import type { CommunitiesPart, CommunityTag, InboxPart, SimCommunity } from '../types';
import type { Act } from './communities';
import { sendPush } from './inbox';

const ANSWER_DAYS = 7;
const iso = (ms: number) => new Date(ms).toISOString();
const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) =>
  a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase();

const LINK =
  /^(instagram\.com(\/[A-Za-z0-9._-]+)+|chat\.whatsapp\.com\/(invite\/)?[A-Za-z0-9]{10,})$/;

/** "https://www.instagram.com/example/?x=1" as "instagram.com/example"; null for anything else. */
export function groupLink(link: string): string | null {
  const bare = oneLine(link)
    .replace(/^(https?:\/\/)?(www\.)?/i, '')
    .replace(/\/*([?#].*)?$/, '');
  const [host = ''] = bare.split('/');
  const clean = host.toLowerCase() + bare.slice(host.length);
  return LINK.test(clean) ? clean : null;
}

/** The person's latest request, or null. One they took back is gone. */
export const requestFor = (part: CommunitiesPart, userId: string): CommunityRequest | null => {
  const found = (part.requests ?? []).findLast((r) => r.userId === userId);
  if (!found) return null;
  const { userId: _, ...request } = found;
  return request;
};

export function sendRequest(
  part: CommunitiesPart,
  input: CommunityRequestInput,
  userId: string,
  now: number,
): Act {
  const refuse = (reason: string): Act => ({ part, result: { ok: false, reason } });
  const latest = requestFor(part, userId);
  if (latest?.status === 'declined' && !latest.canSendAgain) return refuse('not_allowed');
  if (part.roles.some((r) => r.userId === userId)) return refuse('already_organiser');
  if (latest?.status === 'waiting') return refuse('already_waiting');
  const name = oneLine(input.name);
  if (part.communities.some((c) => sameName(c.name, name))) return refuse('name_taken');
  const link = groupLink(input.link);
  if (!link) return refuse('bad_link');
  const seq = part.seq + 1;
  const request = {
    ...input,
    name,
    about: input.about.trim(),
    link,
    id: `ask${seq}`,
    userId,
    status: 'waiting' as const,
    sentAt: iso(now),
    answerBy: iso(now + ANSWER_DAYS * 86_400_000),
    answeredAt: null,
    reason: null,
    canSendAgain: false,
    communityId: null,
  };
  return {
    part: { ...part, seq, requests: [...(part.requests ?? []), request] },
    result: { ok: true },
  };
}

export const withdrawRequest = (part: CommunitiesPart, userId: string): Act => ({
  part: {
    ...part,
    requests: (part.requests ?? []).filter((r) => r.userId !== userId || r.status !== 'waiting'),
  },
  result: { ok: true },
});

/** The team's answer to a waiting request: a yes makes the community, a no gives the reason. */
export function answerAsTeam(
  part: CommunitiesPart,
  inbox: InboxPart,
  userId: string,
  answer: { approve: true } | { approve: false; reason: string; brokeRules?: boolean },
  now: number,
): { part: CommunitiesPart; inbox: InboxPart } {
  const asked = requestFor(part, userId);
  if (asked?.status !== 'waiting') return { part, inbox };
  const answered = (change: Partial<CommunityRequest>) =>
    (part.requests ?? []).map((r) =>
      r.id === asked.id ? { ...r, answeredAt: iso(now), ...change } : r,
    );
  if (!answer.approve) {
    const { reason, brokeRules = false } = answer;
    return {
      part: {
        ...part,
        requests: answered({ status: 'declined', reason, canSendAgain: !brokeRules }),
      },
      inbox: sendPush(
        inbox,
        {
          userId,
          kind: 'community',
          title: `${asked.name} was not approved`,
          body: reason,
          link: '/communities/request',
        },
        now,
      ),
    };
  }
  const community: SimCommunity = {
    id: asked.id,
    name: asked.name,
    kind: asked.kind,
    tag: asked.kind as CommunityTag,
    area: 'Lahore',
    often: asked.often,
    // What they wrote waits in 13.2 as a draft.
    about: '',
    whatsapp: asked.link.startsWith('chat.whatsapp.com') ? `https://${asked.link}` : null,
    photos: [],
    initials: asked.name
      .split(' ')
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join(''),
    cafeIds: [],
    others: { members: 0, followers: 0 },
    pastEventsBefore: 0,
    createdAt: iso(now),
  };
  return {
    part: {
      ...part,
      communities: [...part.communities, community],
      roles: [...part.roles, { communityId: community.id, userId, role: 'organiser' }],
      memberships: [
        ...part.memberships,
        {
          communityId: community.id,
          userId,
          kind: 'member',
          since: iso(now),
          alerts: { events: true, announcements: true },
        },
      ],
      requests: answered({ status: 'approved', communityId: community.id }),
    },
    inbox: sendPush(
      inbox,
      {
        userId,
        kind: 'community',
        title: `${asked.name} is approved`,
        body: 'People can find it in Discover from now on.',
        link: `/communities/${community.id}`,
      },
      now,
    ),
  };
}
