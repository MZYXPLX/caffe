// What the server does with `select`, for a test's stand-in: a row with only the columns asked for,
// and the rows of other tables inside it, such as `brands(name, cards(punches))`.
export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;
/** A filter on a row inside, `community_members.user_id`: it keeps the row it is in. */
export type InnerFilter = { path: string; value: unknown };

/** The one row a column of this table points at. */
const ONE: Record<string, Record<string, string>> = {
  cards: { brands: 'brand_id' },
  rewards: { brands: 'brand_id' },
  cafes: { brands: 'brand_id' },
  events: { communities: 'community_id', cafes: 'cafe_id' },
};
/** The rows of another table that point at this one. */
const MANY: Record<string, Record<string, string>> = {
  brands: { cafes: 'brand_id', cards: 'brand_id' },
  communities: {
    community_roles: 'community_id',
    community_members: 'community_id',
    community_followers: 'community_id',
    community_alerts: 'community_id',
  },
  visits: { punch_ledger: 'visit_id' },
};

/** "id, brands(name, cafes(id))" as its parts at the top level. */
function partsOf(select: string): { name: string; inner?: string }[] {
  const parts: string[] = [];
  let depth = 0;
  let part = '';
  for (const letter of select) {
    if (letter === '(') depth += 1;
    if (letter === ')') depth -= 1;
    if (letter === ',' && depth === 0) {
      parts.push(part);
      part = '';
    } else part += letter;
  }
  return [...parts, part].map((text) => {
    const whole = text.trim();
    const open = whole.indexOf('(');
    if (open < 0) return { name: whole };
    // "events!inner(id)" is events.
    return { name: whole.slice(0, open).split('!')[0]!, inner: whole.slice(open + 1, -1) };
  });
}

/** `row` of `table` as `select` asks for it. What a test wrote inside the row by hand stays. */
export function selected(
  tables: Tables,
  table: string,
  row: Row,
  select: string | undefined,
  filters: readonly InnerFilter[] = [],
  path = '',
): Row {
  if (!select || select === '*') return row;
  const out: Row = {};
  for (const { name, inner } of partsOf(select)) {
    if (inner === undefined || name in row) {
      out[name] = row[name];
      continue;
    }
    const here = `${path}${name}.`;
    const pick = (found: Row) => selected(tables, name, found, inner, filters, here);
    const rows = tables[name] ?? [];
    const to = ONE[table]?.[name];
    const from = MANY[table]?.[name];
    if (to) {
      const found = rows.find((r) => r.id === row[to]);
      out[name] = found ? pick(found) : null;
    } else if (from) {
      const mine = filters.filter((f) => f.path.slice(0, f.path.lastIndexOf('.') + 1) === here);
      out[name] = rows
        .filter((r) => r[from] === row.id)
        .filter((r) => mine.every((f) => r[f.path.slice(here.length)] === f.value))
        .map(pick);
    } else throw new Error(`The stand-in does not know ${name} inside ${table}`);
  }
  return out;
}
