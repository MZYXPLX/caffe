// Café form rules. They match the checks on public.cafes (M2a).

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

export const CAFE_LIMITS = { nameMax: 80, areaMax: 60, cityMax: 60, addressMax: 200 } as const;

// Phase 1 is Lahore only, but any point in Pakistan is accepted. The check catches swapped
// latitude and longitude, which would otherwise put a café in another country.
export const PAKISTAN_BOUNDS = { latMin: 23.5, latMax: 37.5, lngMin: 60.5, lngMax: 78 } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CafeInput = {
  brand_id: string;
  name: string;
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

export function parseCafeForm(form: FormSource): Parsed<CafeInput> {
  const errors: FieldErrors = {};
  const L = CAFE_LIMITS;
  const B = PAKISTAN_BOUNDS;

  const brandId = text(form, 'brand_id');
  if (!UUID.test(brandId)) errors.brand_id = 'Choose a brand.';

  const name = text(form, 'name');
  const nameError = requiredText(name, 'a name', L.nameMax);
  if (nameError) errors.name = nameError;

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

  if (failed(errors) || lat === null || lng === null || !isStatus(status)) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    data: {
      brand_id: brandId,
      name,
      address: address === '' ? null : address,
      area,
      city,
      location: { lat, lng },
      hours,
      status,
    },
  };
}
