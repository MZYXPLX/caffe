'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/brands', label: 'Brands' },
  { href: '/cafes', label: 'Cafés' },
  { href: '/communities', label: 'Communities' },
  { href: '/community-requests', label: 'Community requests' },
  { href: '/paid-events', label: 'Paid events' },
  { href: '/verification', label: 'Verification' },
  { href: '/people-reports', label: 'People reports' },
  { href: '/reports', label: 'Review reports' },
  { href: '/flags', label: 'Flags' },
  { href: '/challenges', label: 'Challenges' },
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
