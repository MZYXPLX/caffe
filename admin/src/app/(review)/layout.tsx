import type { ReactNode } from 'react';

import { Nav } from '@/components/Nav';
import { requireReviewerOrAdmin } from '@/lib/auth';

import { signOut } from '../actions';

/** For the pages a reviewer may open without being on the team. */
export default async function ReviewLayout({ children }: { children: ReactNode }) {
  const { isAdmin } = await requireReviewerOrAdmin();

  return (
    <>
      <header className="top-bar">
        <span className="brand">Commotion admin</span>
        <Nav only={isAdmin ? undefined : '/verification'} />
        <div className="who">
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
