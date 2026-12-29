import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';

import { saveCafe } from '../actions';
import { CafeForm } from '../CafeForm';

export const metadata: Metadata = { title: 'Add café · Commotion admin' };

export default async function NewCafePage() {
  const { supabase } = await requireAdmin();
  const { data: brands } = await supabase.from('brands').select('id, name').order('name');

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/cafes">Cafés</Link>
          </p>
          <h1>Add café</h1>
          <p className="muted">
            A café needs no punch card to be on the map. New cafés start as drafts.
          </p>
        </div>
      </div>
      <div className="card">
        <CafeForm
          action={saveCafe.bind(null, null)}
          brands={brands ?? []}
          submitLabel="Add café"
          cancelHref="/cafes"
        />
      </div>
    </>
  );
}
