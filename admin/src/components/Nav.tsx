'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * The app shows no challenges for now (LEADERBOARD_SHOWN in app/src/lib/firstVersion.ts), so there is no
 * way to them here either. Their pages stay at /challenges, and true brings the link back.
 */
const CHALLENGES_SHOWN: boolean = false;

const LINKS = [
  { href: '/brands', label: 'Brands' },
  { href: '/cafes', label: 'Cafés' },
  { href: '/card-requests', label: 'Card requests' },
  { href: '/missing-cafes', label: 'Missing cafés' },
  { href: '/communities', label: 'Communities' },
  { href: '/community-requests', label: 'Community requests' },
  { href: '/events', label: 'Events' },
  { href: '/paid-events', label: 'Paid events' },
  { href: '/verification', label: 'Verification' },
  { href: '/people-reports', label: 'People reports' },
  { href: '/reports', label: 'Review reports' },
  { href: '/flags', label: 'Flags' },
  ...(CHALLENGES_SHOWN ? [{ href: '/challenges', label: 'Challenges' }] : []),
  { href: '/deleted-accounts', label: 'Deleted accounts' },
  { href: '/team', label: 'Team' },
];

/** `only`: the one link for somebody who is not on the team. */
export function Nav({ only }: { only?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      {LINKS.filter(({ href }) => !only || href === only).map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
