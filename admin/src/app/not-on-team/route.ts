import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';

import { landingOf, REVIEWER_PAGE } from '@/app/sign-in/landing';
import { endSession, getSession } from '@/lib/auth';
import { isWhy, JOIN_COOKIE } from '@/lib/signIn';

/**
 * Everybody who is not on the team ends here. A reviewer goes to their own page. Anybody else is
 * signed out, and back on the sign-in page with the reason. An empty account that only this sign-in
 * made is taken away again.
 */
export async function GET(request: NextRequest): Promise<never> {
  const { supabase, user, access } = await getSession();
  if (!user) redirect('/sign-in');
  if (access === 'team') redirect('/cafes');
  const landing = await landingOf(supabase, access);
  if (landing === 'unknown') redirect('/sign-in?why=unreachable');
  // With a reason they asked for something else, such as a code that did not work: say it.
  const why = request.nextUrl.searchParams.get('why');
  if (landing === 'reviewer' && !isWhy(why)) redirect(REVIEWER_PAGE);

  if (landing === 'not_on_team') await supabase.rpc('leave_sign_up');
  await endSession(supabase);
  (await cookies()).delete(JOIN_COOKIE);
  redirect(`/sign-in?why=${landing !== 'banned' && isWhy(why) ? why : landing}`);
}
