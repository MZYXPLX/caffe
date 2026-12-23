// Community and organiser form rules. They match the checks on public.communities and
// public.community_roles.

import { normalisePkMobile, pkMobileError } from '../phone';
import { failed, requiredText, text, type FieldErrors, type FormSource, type Parsed } from './form';

export const COMMUNITY_LIMITS = {
  nameMax: 60,
  slugMin: 3,
  slugMax: 60,
  kindMax: 40,
  areaMax: 60,
  oftenMax: 60,
  aboutMax: 400,
} as const;

/** What the Communities tab filters by. */
export const COMMUNITY_TAGS = ['Books', 'Running', 'Games', 'Writing', 'Poetry'] as const;

export const COMMUNITY_ROLES = ['organiser', 'co-host'] as const;
export type CommunityRoleValue = (typeof COMMUNITY_ROLES)[number];

export const COMMUNITY_ROLE_LABELS: Record<CommunityRoleValue, string> = {
  organiser: 'Organiser',
  'co-host': 'Co-host',
};

export const ORGANISERS_MAX = 3;
export const ORGANISER_NAME_MAX = 60;

export type CommunityInput = {
  name: string;
  slug: string;
  kind: string;
  tag: string;
  area: string;
  often: string;
  about: string;
  whatsapp: string | null;
};

export type OrganiserInput = {
  display_name: string;
  role: CommunityRoleValue;
  /** E.164 +92 mobile. */
  phone: string;
};

export function parseCommunityForm(form: FormSource): Parsed<CommunityInput> {
  const L = COMMUNITY_LIMITS;
  const errors: FieldErrors = {};
  const check = (field: string, error: string | undefined) => {
    if (error) errors[field] = error;
  };

  const name = text(form, 'name');
  check('name', requiredText(name, 'the name', L.nameMax));

  const slug = text(form, 'slug');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    errors.slug =
      'Use small letters and numbers, with single hyphens between words, for example reading-room.';
  } else if (slug.length < L.slugMin || slug.length > L.slugMax) {
    errors.slug = `Keep the link name between ${L.slugMin} and ${L.slugMax} characters.`;
  }

  const kind = text(form, 'kind');
  check('kind', requiredText(kind, 'what it is', L.kindMax));

  const tag = text(form, 'tag');
  if (!(COMMUNITY_TAGS as readonly string[]).includes(tag)) errors.tag = 'Choose a filter.';

  const area = text(form, 'area');
  check('area', requiredText(area, 'the area', L.areaMax));

  const often = text(form, 'often');
  check('often', requiredText(often, 'how often it meets', L.oftenMax));

  // A browser sends a new line as two characters; the app and the database count one.
  const about = text(form, 'about').replace(/\r\n/g, '\n');
  if (about.length > L.aboutMax) {
    errors.about = `Keep About to ${L.aboutMax} characters or fewer. It has ${about.length}.`;
  }

  // WhatsApp adds ?mode=... to some of the links it copies.
  const whatsapp = text(form, 'whatsapp').replace(/\?.*$/, '');
  if (whatsapp !== '' && !/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,}$/.test(whatsapp)) {
    errors.whatsapp =
      'This is not a WhatsApp group link. It starts with https://chat.whatsapp.com/';
  }

  if (failed(errors)) return { ok: false, errors };
  return {
    ok: true,
    data: { name, slug, kind, tag, area, often, about, whatsapp: whatsapp || null },
  };
}

function isRole(value: string): value is CommunityRoleValue {
  return (COMMUNITY_ROLES as readonly string[]).includes(value);
}

export function parseOrganiserForm(form: FormSource): Parsed<OrganiserInput> {
  const errors: FieldErrors = {};

  const displayName = text(form, 'display_name');
  const nameError = requiredText(displayName, 'the name shown', ORGANISER_NAME_MAX);
  if (nameError) errors.display_name = nameError;

  const role = text(form, 'role');
  if (!isRole(role)) errors.role = 'Choose organiser or co-host.';

  const rawPhone = text(form, 'phone');
  const phone = normalisePkMobile(rawPhone);
  if (!phone) {
    errors.phone =
      rawPhone === ''
        ? 'Enter their mobile number.'
        : (pkMobileError(rawPhone) ?? 'Type 10 digits starting with 3.');
  }

  if (failed(errors) || !isRole(role) || !phone) return { ok: false, errors };
  return { ok: true, data: { display_name: displayName, role, phone } };
}

/** All the page shows of an organiser's number. */
export function phoneEnding(phone: string | null | undefined): string {
  return phone ? `Ends in ${phone.slice(-3)}` : 'No number';
}
