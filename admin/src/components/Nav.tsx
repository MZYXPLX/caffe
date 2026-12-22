'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/brands', label: 'Brands' },
  { href: '/cafes', label: 'Cafés' },
  { href: '/communities', label: 'Communities' },
  { href: '/reports', label: 'Review reports' },
  { href: '/challenges', label: 'Challenges' },
  { href: '/accounts/delete', label: 'Delete an account' },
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
