// The full café page for the invented cafés (canvas 4e). Grove's words are the canvas's own;
// the others are made up, or plain where nothing is written for them yet. Every person and
// review here is invented. Review dates follow the world's clock.
import { hasCard, hoursText } from '../../lib/cafe';
import type { CafeDetails, CafePage, CafeReview, MapCafe } from '../types';
import { groveCoffee, juniper } from './cafes';
import type { InventedCity } from './explore';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();

function grove(now: Date): CafeDetails {
  return {
    description:
      'A cosy corner for slow mornings, single-origin coffee and a really good oat flat white. Quiet upstairs room with plug sockets.',
    address: '18-B MM Alam Road, Gulberg III',
    phone: '+92 300 0000001',
    photos: ['counter and bar', 'upstairs room', 'front door'],
    week: [
      { days: 'Monday to Thursday', hours: '7:30\u00a0am to 6\u00a0pm', today: true },
      { days: 'Friday', hours: '7:30\u00a0am to 12\u00a0pm, 2\u00a0pm to 8\u00a0pm', today: false },
      { days: 'Saturday and Sunday', hours: '9\u00a0am to 8\u00a0pm', today: false },
    ],
    rewardText: '6 punches = 1 free drink',
    scores: { coffee: 4.8, atmosphere: 4.5, service: 4.4 },
    tags: [
      { label: 'Good for work', count: 41 },
      { label: 'Quiet mornings', count: 33 },
      { label: 'Plug sockets', count: 20 },
    ],
    reviews: [
      {
        id: 'grove-zq',
        name: 'Zainab Qureshi',
        initials: 'ZQ',
        visitedAt: daysAgo(now, 5),
        checkedIn: false,
        stars: 5,
        text: 'The flat white is consistent and the upstairs room stays quiet until about 9. It gets loud after that, so come early if you need to work.',
        reply: 'Thank you, Zainab. We have added more plug sockets upstairs this month.',
      },
      {
        id: 'grove-ba',
        name: 'Bilal Ahmed',
        initials: 'BA',
        visitedAt: daysAgo(now, 10),
        checkedIn: false,
        stars: 4,
        text: 'Good pour-over and fair prices, Rs 650 for a large latte. Parking on MM Alam Road is hard after 5.',
        reply: null,
      },
    ],
  };
}

function juniperDetails(now: Date): CafeDetails {
  const reviews: CafeReview[] = [
    {
      id: 'juniper-sm',
      name: 'Sana Malik',
      initials: 'SM',
      visitedAt: daysAgo(now, 2),
      checkedIn: false,
      stars: 5,
      text: 'Bright, full of plants and the long table fits a group of eight. The cardamom latte is worth the walk.',
      reply: null,
    },
    {
      id: 'juniper-of',
      name: 'Omar Farooq',
      initials: 'OF',
      visitedAt: daysAgo(now, 6),
      checkedIn: false,
      stars: 4,
      text: 'Friendly and calm in the afternoon. Only a few plug sockets, so bring a charged laptop.',
      reply: 'Thanks, Omar. More sockets are on the way.',
    },
  ];
  return {
    description:
      'Small and bright, with plants on every shelf and a long table for groups. Book circles meet here on weeknights.',
    address: '42 Main Market, Gulberg III',
    photos: ['the long table', 'counter'],
    week: [{ days: 'Every day', hours: '9\u00a0am to 10\u00a0pm', today: true }],
    rewardText: '8 punches = 1 free drink',
    scores: { coffee: 4.7, atmosphere: 4.8, service: 4.6 },
    tags: [{ label: 'Good for groups', count: 2 }],
    reviews,
  };
}

/** For cafés with nothing written yet: their hours every day, and their card if they have one. */
function plain(cafe: MapCafe): CafeDetails {
  const near = (offset: number) =>
    cafe.rating === null
      ? 0
      : Math.min(5, Math.max(1, Math.round((cafe.rating + offset) * 10) / 10));
  return {
    description: null,
    address: `${cafe.area}, ${cafe.city}`,
    // A café without a card has sent the team nothing, so it has no photos either (8.14).
    photos: hasCard(cafe) ? ['inside', 'counter'] : [],
    week: [{ days: 'Every day', hours: hoursText(cafe.opens, cafe.closes), today: true }],
    rewardText: hasCard(cafe) ? `${cafe.slots} punches = 1 free drink` : null,
    scores:
      cafe.rating === null ? null : { coffee: near(0.1), atmosphere: near(0), service: near(-0.1) },
    tags: [],
    reviews: [],
  };
}

function detailsFor(cafe: MapCafe, now: Date): CafeDetails {
  if (cafe.id === groveCoffee.id) return grove(now);
  if (cafe.id === juniper.id) return juniperDetails(now);
  return plain(cafe);
}

/** A café's full page in a city at a moment; null when there is no such café. */
export function cafePageIn(city: InventedCity, id: string, now: Date): CafePage | null {
  // Any café in the city: the ranked lists and search open cafés that are not on the map.
  const cafe = city.cafes.find((c) => c.id === id);
  if (!cafe) return null;
  return {
    cafe,
    clock: city.clock,
    position: city.position,
    details: detailsFor(cafe, now),
  };
}
