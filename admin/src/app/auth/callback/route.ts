import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';

import { landingOf, REVIEWER_PAGE } from '@/app/sign-in/landing';
import { teamAccess } from '@/lib/auth';
import { JOIN_COOKIE, whyRefused } from '@/lib/signIn';
import { createSupabase } from '@/lib/supabase/server';

/**
 * Google, through Supabase, sends the person back here. It makes the session and never gives a
 * role: the server says whether they are on the team or check verifications, and everybody else goes
 * on to be signed out.
 */
export async function GET(request: NextRequest): Promise<never> {
  const params = request.nextUrl.searchParams;
  const refused = whyRefused(params);
  if (refused) redirect(`/sign-in?why=${refused}`);
  const code = params.get('code');
  if (!code) redirect('/sign-in?why=failed');

  const supabase = await createSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    redirect(
      `/sign-in?why=${error.name === 'AuthRetryableFetchError' ? 'unreachable' : 'lost'}`,
    );
  }

  const access = await teamAccess(supabase);
  const jar = await cookies();
  if (access === 'team') {
    jar.delete(JOIN_COOKIE);
    redirect('/cafes');
  }
  if (access === 'not_on_team' && jar.has(JOIN_COOKIE)) redirect('/sign-in/join');
  if ((await landingOf(supabase, access)) === 'reviewer') redirect(REVIEWER_PAGE);
  redirect('/not-on-team');
}
