import Link from 'next/link';
import type { ReactNode } from 'react';

import { Nav } from '@/components/Nav';
import { requireAdmin } from '@/lib/auth';
import { formatE164 } from '@/lib/phone';

import { signOut } from '../actions';

export default async function TeamLayout({ children }: { children: ReactNode }) {
  const { user } = await requireAdmin();
  // Their own address; a number for a test account from before Google.
  const account =
    user.email || (user.phone ? formatE164(`+${user.phone.replace(/^\+/, '')}`) : '');

  return (
    <>
      <header className="top-bar">
        <Link className="brand" href="/cafes">
          Commotion admin
        </Link>
        <Nav />
        <div className="who">
          <span className="muted small num">{account}</span>
          <form action={signOut}>
            <button type="submit" className="link-button">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
