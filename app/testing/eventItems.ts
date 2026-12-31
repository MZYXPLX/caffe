// Events in the shape the server's functions give them (docs/contracts/events-access.md), from rows
// as a test keeps them.
type Row = Record<string, unknown>;
type Tables = { communities?: Row[]; cafes?: Row[]; cards?: Row[] };

const lahoreDay = (at: unknown) =>
  new Date(Date.parse(at as string) + 5 * 3_600_000).toISOString().slice(0, 10);

/** In full, as for a verified person. event_page also has what is in `page`. */
export function eventItem(tables: Tables, event: Row, more: Row = {}): Row {
  const community = tables.communities!.find((c) => c.id === event.community_id)!;
  const cafe = tables.cafes!.find((c) => c.id === event.cafe_id)!;
  const [lon, lat] = (cafe.location as { coordinates: number[] } | undefined)?.coordinates ?? [];
  return {
    id: event.id,
    title: event.title,
    verify: false,
    status: event.status,
    community: { id: community.id, name: community.name, kind: community.kind, mark: null },
    day: lahoreDay(event.starts_at),
    area: cafe.area,
    mine: { status: 'none' },
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    cafe: {
      id: cafe.id,
      brand_id: cafe.brand_id,
      name: cafe.name,
      short_name: cafe.short_name ?? cafe.name,
      area: cafe.area,
      city: cafe.city,
      building: cafe.building,
      paint: cafe.paint,
      address: null,
      lat,
      lon,
      punches: tables.cards?.find((k) => k.brand_id === cafe.brand_id)?.punches ?? null,
    },
    going: event.going_count ?? 0,
    capacity: event.capacity,
    places_left: event.places_left ?? event.capacity,
    audience: event.audience,
    approval: event.audience === 'women',
    perk: event.perk ?? 'none',
    walk_ins: false,
    walk_in_open: false,
    description: event.description,
    button: null,
    cancelled: null,
    organisers: [],
    organiser: false,
    shown: [],
    show_name: { show: false, asked: true },
    here: null,
    attended: null,
    staff: false,
    next: null,
    ...more,
  };
}

/** The same event for a person who is not verified: this and no more. */
export function lockedItem(tables: Tables, event: Row): Row {
  const { id, title, status, community, day, area, mine } = eventItem(tables, event);
  return {
    id,
    title,
    status,
    community,
    day,
    area,
    mine,
    verify: true,
    button: { kind: 'verify' },
  };
}
