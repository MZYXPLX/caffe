import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';

/** Any address that no page has, so that the menu is there too. */
export default async function MissingPage() {
  await requireAdmin();
  notFound();
}
