// Communities and events (page 12).

/** A community event at a partner café, as Explore and Home show it until S3. */
export type SimEvent = {
  id: string;
  cafeId: string;
  community: { id: string; name: string; kind: string };
  title: string;
  startsAt: string;
  endsAt: string;
  going: number;
  capacity: number;
};
