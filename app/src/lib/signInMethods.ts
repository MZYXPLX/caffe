// The Google and Apple sign-ins of one account: what Profile shows, and which of them deleting the
// account asks for.
import { PROVIDERS, type Provider } from './signInProblem';

export type SignInMethod = {
  provider: Provider;
  /** The person's own address there. Shown to nobody else. */
  email: string | null;
  addedAt: string;
};

export type SignInMethods = {
  methods: SignInMethod[];
  /** The hidden test login: an address and a password, and neither of the two. */
  testLogin: boolean;
};

/** What the person reads as "their" account there. A hidden Apple address says nothing to them. */
export const methodText = ({ email }: SignInMethod): string =>
  !email ? 'Connected' : email.endsWith('@privaterelay.appleid.com') ? 'Email hidden' : email;

/** The ones that can still be added. */
export const missingProviders = (methods: SignInMethod[]): Provider[] =>
  PROVIDERS.filter((provider) => !methods.some((m) => m.provider === provider));

/** The server does not take one added less than a day ago as proof for deleting (CF050). */
const SETTLED_MS = 24 * 60 * 60_000;

/**
 * Which one proves that it is them: Apple where there is one, so the link with Apple can be ended
 * too. One added in the last day does not count, unless the account began with it.
 */
export function proofProvider(methods: SignInMethod[], now: number): Provider | null {
  const oldestFirst = [...methods].sort((a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt));
  const settled = oldestFirst.filter((m, i) => i === 0 || now - Date.parse(m.addedAt) > SETTLED_MS);
  return (settled.find((m) => m.provider === 'apple') ?? settled[0])?.provider ?? null;
}
