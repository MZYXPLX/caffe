// Café form rules. They match the checks on public.cafes (M2a).

import type { Database } from '@db/types';

import type { LatLng } from '../location';
import {
  decimal,
  failed,
  requiredText,
  text,
  type FieldErrors,
  type FormSource,
  type Parsed,
} from './form';
import { parseHoursFields, type Hours } from './hours';

export const CAFE_STATUSES = ['draft', 'live', 'paused'] as const;
export type CafeStatusValue = (typeof CAFE_STATUSES)[number];

export const CAFE_STATUS_LABELS: Record<CafeStatusValue, string> = {
  draft: 'Draft',
  live: 'Live',
  paused: 'Paused',
};

export type CafeBuilding = Database['public']['Enums']['cafe_building'];
export type CafePaint = Database['public']['Enums']['cafe_paint'];

/** The names the owner sees too (app/src/lib/cafeIcon). */
export const CAFE_BUILDING_LABELS: Record<CafeBuilding, string> = {
  cornerShop: 'Corner shop',
  kiosk: 'Kiosk',
  cottage: 'Cottage',
  pavementCafe: 'Pavement café',
  gardenCafe: 'Garden café',
  roofTerrace: 'Roof terrace',
  roundCafe: 'Round café',
  coffeeVan: 'Coffee van',
};

export const CAFE_PAINT_LABELS: Record<CafePaint, string> = {
  brick: 'Brick red',
  mustard: 'Mustard',
  olive: 'Olive',
  bottle: 'Bottle green',
  denim: 'Denim blue',
  cream: 'Cream',
};

export const CAFE_LIMITS = {
  nameMax: 80,
  shortNameMax: 40,
  descriptionMax: 400,
  areaMax: 60,
  cityMax: 60,
  addressMax: 200,
} as const;

// Phase 1 is Lahore only, but any point in Pakistan is accepted. The check catches swapped
// latitude and longitude, which would otherwise put a café in another country.
export const PAKISTAN_BOUNDS = { latMin: 23.5, latMax: 37.5, lngMin: 60.5, lngMax: 78 } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CafeInput = {
  /** Null for a café without a punch card. */
  brand_id: string | null;
  name: string;
  short_name: string | null;
  description: string | null;
  /** E.164, a mobile or a landline. */
  phone: string | null;
  building: CafeBuilding;
  paint: CafePaint;
  address: string | null;
  area: string;
  city: string;
  location: LatLng;
  hours: Hours;
  status: CafeStatusValue;
};

function isStatus(value: string): value is CafeStatusValue {
  return (CAFE_STATUSES as readonly string[]).includes(value);
}

function isBuilding(value: string): value is CafeBuilding {
  return Object.hasOwn(CAFE_BUILDING_LABELS, value);
}

function isPaint(value: string): value is CafePaint {
  return Object.hasOwn(CAFE_PAINT_LABELS, value);
}

/** 042 111 222 333, 0300 1234567 or +92 42 ... as +92..., or null: 9 or 10 digits after the code. */
export function publicPhone(raw: string): string | null {
  const digits = raw.replace(/[\s().-]/g, '').replace(/^(\+92|0092|92(?=\d{9,10}$)|0)0?/, '');
  return /^[1-9]\d{8,9}$/.test(digits) ? `+92${digits}` : null;
}

/** `mayLackBrand`: a café that is there already may have none; the database asks for one with a punch card. */
export function parseCafeForm(form: FormSource, mayLackBrand = false): Parsed<CafeInput> {
  const errors: FieldErrors = {};
  const L = CAFE_LIMITS;
  const B = PAKISTAN_BOUNDS;

  const brandId = text(form, 'brand_id');
  if (!UUID.test(brandId) && !(mayLackBrand && brandId === '')) errors.brand_id = 'Choose a brand.';

  const name = text(form, 'name');
  const nameError = requiredText(name, 'a name', L.nameMax);
  if (nameError) errors.name = nameError;

  const shortName = text(form, 'short_name');
  if (shortName.length > L.shortNameMax) {
    errors.short_name = `Keep the short name to ${L.shortNameMax} characters or fewer.`;
  }

  // A browser sends a new line as two characters; the database counts one.
  const description = text(form, 'description').replace(/\r\n/g, '\n');
  if (description.length > L.descriptionMax) {
    errors.description = `Keep the description to ${L.descriptionMax} characters or fewer.`;
  }

  const phoneRaw = text(form, 'phone');
  const phone = phoneRaw === '' ? null : publicPhone(phoneRaw);
  if (phoneRaw !== '' && !phone) {
    errors.phone = 'Enter a number in Pakistan, such as 0300 1234567 or 042 12345678.';
  }

  const building = text(form, 'building');
  if (!isBuilding(building)) errors.building = 'Choose a building.';
  const paint = text(form, 'paint');
  if (!isPaint(paint)) errors.paint = 'Choose a colour.';

  const address = text(form, 'address');
  if (address.length > L.addressMax) {
    errors.address = `Keep the address to ${L.addressMax} characters or fewer.`;
  }

  const area = text(form, 'area');
  const areaError = requiredText(area, 'the area, such as Gulberg III', L.areaMax);
  if (areaError) errors.area = areaError;

  const city = text(form, 'city') || 'Lahore';
  if (city.length > L.cityMax) errors.city = `Keep the city to ${L.cityMax} characters or fewer.`;

  const lat = decimal(text(form, 'latitude'));
  const lng = decimal(text(form, 'longitude'));
  if (lat === null || lat < -90 || lat > 90) {
    errors.latitude = 'Enter the latitude as a decimal number, such as 31.5117.';
  }
  if (lng === null || lng < -180 || lng > 180) {
    errors.longitude = 'Enter the longitude as a decimal number, such as 74.3436.';
  }
  if (lat !== null && lng !== null && !errors.latitude && !errors.longitude) {
    const inPakistan = lat >= B.latMin && lat <= B.latMax && lng >= B.lngMin && lng <= B.lngMax;
    if (!inPakistan) {
      errors.latitude =
        'This point is outside Pakistan. Check that latitude and longitude are not swapped.';
    }
  }

  const { hours, errors: hourErrors } = parseHoursFields((field) => text(form, field));
  Object.assign(errors, hourErrors);

  const status = text(form, 'status');
  if (!isStatus(status)) errors.status = 'Choose a status.';

  if (
    failed(errors) ||
    lat === null ||
    lng === null ||
    !isStatus(status) ||
    !isBuilding(building) ||
    !isPaint(paint)
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    data: {
      brand_id: brandId === '' ? null : brandId,
      name,
      short_name: shortName === '' ? null : shortName,
      description: description === '' ? null : description,
      phone,
      building,
      paint,
      address: address === '' ? null : address,
      area,
      city,
      location: { lat, lng },
      hours,
      status,
    },
  };
}
