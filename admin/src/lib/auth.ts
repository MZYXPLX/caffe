import type { User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { accessOf, type Access } from './signIn';
import { createSupabase, type AdminSupabase } from './supabase/server';

type Session = { supabase: AdminSupabase; user: User | null; access: Access; isAdmin: boolean };

/** Whether the signed-in person is on the Commotion team, by public.is_admin(). */
export async function teamAccess(supabase: AdminSupabase): Promise<Access> {
  const { data, error } = await supabase.rpc('is_admin');
  return accessOf(data, error);
}

/** The signed-in person and whether they are on the Commotion team. Once per request. */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, access: 'not_on_team', isAdmin: false };
  const access = await teamAccess(supabase);
  return { supabase, user, access, isAdmin: access === 'team' };
});

/** Signs this browser out of the admin only, not the person's phones. Actions and routes only. */
export async function endSession(supabase: AdminSupabase): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
  // When Supabase could not be reached the session is still here. It must not stay.
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (/^sb-.+-auth-token/.test(name)) jar.delete(name);
  }
}

/**
 * For every admin page and action: the signed-in Commotion team member's client, or a redirect.
 * Row-level security enforces the same rule on every query; this only keeps others off the pages.
 */
export async function requireAdmin(): Promise<{ supabase: AdminSupabase; user: User }> {
  const { supabase, user, access } = await getSession();
  if (!user) redirect('/sign-in');
  if (access === 'unknown') redirect('/sign-in?why=unreachable');
  if (access !== 'team') redirect('/not-on-team');
  return { supabase, user };
}

/** Whether the signed-in person looks at verification requests. A role apart from the team. */
export const isVerificationReviewer = cache(async (): Promise<boolean> => {
  const { supabase, user } = await getSession();
  if (!user) return false;
  const { data } = await supabase.rpc('is_verification_reviewer');
  return data === true;
});

/** For the verification page: a reviewer, or a team member, who sees only the numbers. */
export async function requireReviewerOrAdmin(): Promise<{
  supabase: AdminSupabase;
  user: User;
  isAdmin: boolean;
  isReviewer: boolean;
}> {
  const { supabase, user, isAdmin } = await getSession();
  if (!user) redirect('/sign-in');
  const isReviewer = await isVerificationReviewer();
  if (!isAdmin && !isReviewer) redirect('/not-on-team');
  return { supabase, user, isAdmin, isReviewer };
}

/** For a request itself and for deciding about it: reviewers only. The database checks it again. */
export async function requireReviewer(): Promise<{ supabase: AdminSupabase; user: User }> {
  const { supabase, user, isReviewer } = await requireReviewerOrAdmin();
  if (!isReviewer) redirect('/verification');
  return { supabase, user };
}
