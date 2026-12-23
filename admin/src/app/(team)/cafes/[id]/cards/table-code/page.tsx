import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { PrintButton, TableCodeSheet } from '@/components/PrintSheet';
import { requireAdmin } from '@/lib/auth';

export const metadata: Metadata = { title: 'Code for tables and the counter · Commotion admin' };

export default async function TableCodePage({ params }: PageProps<'/cafes/[id]/cards/table-code'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: cafe } = await supabase.from('cafes').select('id, name').eq('id', id).maybeSingle();
  if (!cafe) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href={`/cafes/${cafe.id}/cards`}>Printed cards at {cafe.name}</Link>
          </p>
          <h1>Code for tables and the counter</h1>
        </div>
        <PrintButton>Print the sheet</PrintButton>
      </div>
      <section className="card print-area" aria-label="The sheet">
        <p className="muted small">
          The same code on every one. It opens the right store for the phone, and gives no punches
          by itself. Print it as often as you like.
        </p>
        <TableCodeSheet cafeName={cafe.name} />
      </section>
    </>
  );
}
