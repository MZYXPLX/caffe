import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';

import { saveCommunity } from '../actions';
import { CommunityForm } from '../CommunityForms';

export const metadata: Metadata = { title: 'Create community · Commotion admin' };

export default async function NewCommunityPage() {
  await requireAdmin();
  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/communities">Communities</Link>
          </p>
          <h1>Create community</h1>
          <p className="muted">
            It shows in the app as soon as you create it. You add its organisers on the next page.
          </p>
        </div>
      </div>
      <div className="card">
        <CommunityForm action={saveCommunity.bind(null, null)} submitLabel="Create community" />
      </div>
    </>
  );
}
