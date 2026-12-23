'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/brands', label: 'Brands' },
  { href: '/cafes', label: 'Cafés' },
  { href: '/communities', label: 'Communities' },
  { href: '/community-requests', label: 'Community requests' },
  { href: '/people-reports', label: 'People reports' },
  { href: '/reports', label: 'Review reports' },
  { href: '/flags', label: 'Flags' },
  { href: '/challenges', label: 'Challenges' },
  { href: '/team', label: 'Team' },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      {LINKS.map(({ href, label }) => (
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
