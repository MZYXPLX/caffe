import { describe, expect, it } from 'vitest';

import { parseCafeForm } from './cafe';
import { hoursToFields, normaliseTime, parseDayHours, parseHoursFields } from './hours';
import { form } from './testForm';

const valid = {
  brand_id: 'a0000000-0000-4000-8000-000000000001',
  name: 'Grove Coffee',
  address: 'Example address, Gulberg III',
  area: 'Gulberg III',
  city: 'Lahore',
  latitude: '31.5117',
  longitude: '74.3436',
  status: 'draft',
  hours_mon: '08:00-23:00',
};

describe('parseCafeForm', () => {
  it('accepts a valid café', () => {
    const result = parseCafeForm(form(valid));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toMatchObject({
      brand_id: valid.brand_id,
      name: 'Grove Coffee',
      area: 'Gulberg III',
      city: 'Lahore',
      location: { lat: 31.5117, lng: 74.3436 },
      status: 'draft',
    });
    expect(result.data.hours.mon).toEqual([['08:00', '23:00']]);
    expect(result.data.hours.tue).toEqual([]);
  });

  it('stores a blank address as null and defaults the city to Lahore', () => {
    const result = parseCafeForm(form({ ...valid, address: '  ', city: '' }));
    expect(result.ok && result.data.address).toBeNull();
    expect(result.ok && result.data.city).toBe('Lahore');
  });

  it('needs a brand, a name and an area', () => {
    const result = parseCafeForm(form({ ...valid, brand_id: '', name: '', area: '' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.brand_id).toBe('Choose a brand.');
    expect(result.errors.name).toBe('Enter a name.');
    expect(result.errors.area).toMatch(/^Enter the area/);
  });

  it.each(['draft', 'live', 'paused'])('accepts status %s', (status) => {
    expect(parseCafeForm(form({ ...valid, status })).ok).toBe(true);
  });

  it('rejects an unknown status', () => {
    const result = parseCafeForm(form({ ...valid, status: 'closed' }));
    expect(!result.ok && result.errors.status).toBe('Choose a status.');
  });

  it.each([
    ['latitude', 'abc'],
    ['latitude', '91'],
    ['longitude', ''],
    ['longitude', '74,3436'],
  ])('rejects %s %j', (field, value) => {
    const result = parseCafeForm(form({ ...valid, [field]: value }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[field]).toMatch(/decimal number/);
  });

  it('catches swapped latitude and longitude', () => {
    const result = parseCafeForm(form({ ...valid, latitude: '74.3436', longitude: '31.5117' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.latitude).toMatch(/swapped/);
  });

  it('reports a bad hours field against its day', () => {
    const result = parseCafeForm(form({ ...valid, hours_fri: '8 to 11' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.hours_fri).toMatch(/08:00-23:00/);
  });
});

describe('hours', () => {
  it('normalises times', () => {
    expect(normaliseTime('8:00')).toBe('08:00');
    expect(normaliseTime('23.30')).toBe('23:30');
    expect(normaliseTime('24:00')).toBeNull();
    expect(normaliseTime('12:60')).toBeNull();
    expect(normaliseTime('8')).toBeNull();
  });

  it('reads one day: blank is closed, several ranges, en dashes, past midnight', () => {
    expect(parseDayHours('')).toEqual({ ranges: [] });
    expect(parseDayHours('8:00 - 14:00, 16:00–23:00')).toEqual({
      ranges: [
        ['08:00', '14:00'],
        ['16:00', '23:00'],
      ],
    });
    expect(parseDayHours('18:00-02:00')).toEqual({ ranges: [['18:00', '02:00']] });
    expect(parseDayHours('08:00-00:00')).toEqual({ ranges: [['08:00', '00:00']] });
  });

  it('rejects equal times, bad text and too many ranges', () => {
    expect(parseDayHours('09:00-09:00')).toEqual({
      error: 'Opening and closing times must differ.',
    });
    expect(parseDayHours('all day')).toHaveProperty('error');
    expect(parseDayHours('08:00-09:00, 10:00-11:00, 12:00-13:00, 14:00-15:00')).toHaveProperty(
      'error',
    );
  });

  it('stores {} when no day has hours, and [] for closed days otherwise', () => {
    expect(parseHoursFields(() => '').hours).toEqual({});
    const { hours } = parseHoursFields((name) => (name === 'hours_sat' ? '09:00-00:00' : ''));
    expect(hours).toEqual({
      mon: [],
      tue: [],
      wed: [],
      thu: [],
      fri: [],
      sat: [['09:00', '00:00']],
      sun: [],
    });
  });

  it('turns stored hours back into form fields', () => {
    const fields = hoursToFields({
      mon: [
        ['08:00', '14:00'],
        ['16:00', '23:00'],
      ],
      sun: [],
      bad: 'x',
    });
    expect(fields.hours_mon).toBe('08:00-14:00, 16:00-23:00');
    expect(fields.hours_sun).toBe('');
    expect(fields.hours_tue).toBe('');
    expect(hoursToFields(null).hours_mon).toBe('');
  });
});
