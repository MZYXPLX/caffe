// One-time links from the Commotion team (docs/contracts/sign-in.md): one gives one person a role at
// a café, in a community or on the team. The app shows what it does before they accept.

export type LinkRole = 'owner' | 'barista' | 'organiser' | 'co-host' | 'team';

export type RoleOffer = {
  role: LinkRole;
  /** How the team wrote their name: in the café's staff list, or on the community's page. */
  name: string;
  place: { kind: 'cafe' | 'community' | 'team'; id: string | null; name: string };
  expiresAt: string;
};

export type LinkProblem =
  | 'wrong'
  | 'used'
  | 'withdrawn'
  | 'expired'
  /** The link is good, but the role cannot be given to this person now. */
  | 'already'
  | 'full'
  | 'nameTaken'
  | 'staffGone'
  | 'testLogin'
  | 'signedOut'
  | 'network'
  | 'failed';

export type RoleLinkAnswer = { ok: true; offer: RoleOffer } | { ok: false; problem: LinkProblem };

export type RoleLinkSource = {
  /** What the link offers. Changes nothing. */
  look(code: string): Promise<RoleLinkAnswer>;
  /** Takes the role, and uses the link up. */
  accept(code: string): Promise<RoleLinkAnswer>;
};

export const emptyRoleLinks: RoleLinkSource = {
  look: async () => ({ ok: false, problem: 'wrong' }),
  accept: async () => ({ ok: false, problem: 'wrong' }),
};

export const LINK_CODE_LENGTH = 12;

/** The code in what somebody typed or pasted, a whole link included. */
export function linkCodeIn(raw: string): string {
  const inLink = /\/l\/([^/?#\s]+)/i.exec(raw);
  return (inLink?.[1] ?? raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LINK_CODE_LENGTH);
}
