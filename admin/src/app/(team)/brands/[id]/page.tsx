import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';

import { saveBrand } from '../actions';
import { BrandForm } from '../BrandForm';

export const metadata: Metadata = { title: 'Edit brand · Commotion admin' };

export default async function EditBrandPage({ params }: PageProps<'/brands/[id]'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: brand } = await supabase
    .from('brands')
    .select('id, name, card_slots, reward_text, max_drinks_per_scan')
    .eq('id', id)
    .maybeSingle();
  if (!brand) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/brands">Brands</Link>
          </p>
          <h1>{brand.name}</h1>
        </div>
      </div>
      <div className="card">
        <BrandForm
          action={saveBrand.bind(null, brand.id)}
          submitLabel="Save brand"
          initial={{
            name: brand.name,
            card_slots: String(brand.card_slots),
            reward_text: brand.reward_text,
            max_drinks_per_scan: String(brand.max_drinks_per_scan),
          }}
        />
      </div>
    </>
  );
}
