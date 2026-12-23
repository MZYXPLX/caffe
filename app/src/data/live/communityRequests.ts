// Asking for a community, from the server (J3, 20261224170000_community_requests.sql). The server
// decides whether one may be sent; its refusals come back by name.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource, CommunityResult } from '../communityTypes';
import type { CommunityRequest } from '../types';
import { refusal } from './eventLife';

type RequestJson = {
  id: string;
  status: CommunityRequest['status'];
  name: string;
  kind: string;
  about: string;
  link: string;
  people: string;
  often: string;
  sent_at: string;
  answer_by: string;
  answered_at: string | null;
  reason: string | null;
  can_send_again: boolean;
  community_id: string | null;
};

export function requestOf(json: unknown): CommunityRequest | null {
  if (!json) return null;
  const r = json as RequestJson;
  return {
    id: r.id,
    status: r.status,
    name: r.name,
    kind: r.kind,
    about: r.about,
    link: r.link,
    people: r.people,
    often: r.often,
    sentAt: r.sent_at,
    answerBy: r.answer_by,
    answeredAt: r.answered_at,
    reason: r.reason,
    canSendAgain: r.can_send_again,
    communityId: r.community_id,
  };
}

type Me = { db: TypedSupabaseClient; userId: string };

export function liveCommunityRequests({
  signedIn,
  write,
}: {
  signedIn: () => Promise<Me | null>;
  write: (run: (me: Me) => Promise<CommunityResult>) => Promise<CommunityResult>;
}): Pick<
  CommunitiesSource,
  'communityRequest' | 'sendCommunityRequest' | 'withdrawCommunityRequest'
> {
  return {
    async communityRequest() {
      const me = await signedIn();
      if (!me) return null;
      const { data, error } = await me.db.rpc('my_community_request');
      if (error) throw error;
      return requestOf(data);
    },
    sendCommunityRequest: (input) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('submit_community_request', {
          p_name: input.name,
          p_kind: input.kind,
          p_about: input.about,
          p_link: input.link,
          p_people: input.people,
          p_often: input.often,
        });
        return error ? refusal(error) : { ok: true };
      }),
    withdrawCommunityRequest: () =>
      write(async ({ db }) => {
        const { error } = await db.rpc('withdraw_community_request');
        return error ? refusal(error) : { ok: true };
      }),
  };
}
