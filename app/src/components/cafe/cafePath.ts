/** What a person was doing when sign-in came between: the café's page goes on with it. */
export type CafeThen = 'ask' | 'checkIn' | 'plan';

export const cafePath = (cafeId: string, then?: CafeThen) =>
  `/explore/cafe/${encodeURIComponent(cafeId)}${then ? `?then=${then}` : ''}`;
