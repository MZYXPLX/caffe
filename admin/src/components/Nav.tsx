'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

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
  // On a narrow window the links wait behind a button. The page they were opened on: another page closes them.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const links = LINKS.filter(({ href }) => !only || href === only);
  return (
    <nav aria-label="Main" className={open || links.length < 2 ? 'open' : undefined}>
      {links.length > 1 ? (
        <button
          type="button"
          className="button secondary compact menu"
          aria-expanded={open}
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          Menu
        </button>
      ) : null}
      <div className="links">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
