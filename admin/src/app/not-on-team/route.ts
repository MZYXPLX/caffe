import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';

import { endSession, getSession } from '@/lib/auth';
import { isWhy, JOIN_COOKIE } from '@/lib/signIn';

/**
 * Everybody who is not on the team ends here: signed out, and back on the sign-in page with the
 * reason. An empty account that only this sign-in made is taken away again.
 */
export async function GET(request: NextRequest): Promise<never> {
  const { supabase, user, access } = await getSession();
  if (!user) redirect('/sign-in');
  if (access === 'team') redirect('/cafes');
  if (access === 'unknown') redirect('/sign-in?why=unreachable');

  if (access === 'not_on_team') await supabase.rpc('leave_sign_up');
  await endSession(supabase);
  (await cookies()).delete(JOIN_COOKIE);
  const why = request.nextUrl.searchParams.get('why');
  redirect(`/sign-in?why=${access === 'not_on_team' && isWhy(why) ? why : access}`);
}
