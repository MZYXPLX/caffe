// Café locations are a PostGIS geography(Point, 4326). PostgREST returns the column as hex EWKB
// ("0101000020E6100000..."), and accepts EWKT ("SRID=4326;POINT(lng lat)") on insert and update.

export type LatLng = { lat: number; lng: number };

/** EWKT for a point. PostGIS takes longitude first. */
export function toEwkt({ lat, lng }: LatLng): string {
  return `SRID=4326;POINT(${lng} ${lat})`;
}

const WKB_POINT = 1;
const EWKB_SRID_FLAG = 0x20000000;

function fromHexEwkb(hex: string): LatLng | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const view = new DataView(bytes.buffer);
  if (bytes.length < 21) return null;

  const littleEndian = view.getUint8(0) === 1;
  const type = view.getUint32(1, littleEndian);
  let offset = 5;
  if (type & EWKB_SRID_FLAG) offset += 4;
  if ((type & 0xffff) !== WKB_POINT || bytes.length < offset + 16) return null;

  const lng = view.getFloat64(offset, littleEndian);
  const lat = view.getFloat64(offset + 8, littleEndian);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function fromWkt(text: string): LatLng | null {
  const match = /POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i.exec(text);
  if (!match) return null;
  const lng = Number(match[1]);
  const lat = Number(match[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** A point from whatever the API returned: hex EWKB, WKT or EWKT, or GeoJSON. */
export function parsePoint(value: unknown): LatLng | null {
  if (typeof value === 'string') {
    return /point/i.test(value) ? fromWkt(value) : fromHexEwkb(value);
  }
  if (value && typeof value === 'object') {
    const geo = value as { type?: unknown; coordinates?: unknown };
    if (geo.type === 'Point' && Array.isArray(geo.coordinates)) {
      const [lng, lat] = geo.coordinates as unknown[];
      if (typeof lat === 'number' && typeof lng === 'number') return { lat, lng };
    }
  }
  return null;
}
