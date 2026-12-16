import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';

import { saveBrand } from '../actions';
import { BrandForm } from '../BrandForm';

export const metadata: Metadata = { title: 'Add brand · Commotion admin' };

export default async function NewBrandPage() {
  await requireAdmin();
  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/brands">Brands</Link>
          </p>
          <h1>Add brand</h1>
        </div>
      </div>
      <div className="card">
        <BrandForm action={saveBrand.bind(null, null)} submitLabel="Add brand" />
      </div>
    </>
  );
}
