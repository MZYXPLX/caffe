import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { readSupabaseEnv } from './lib/env';

const SIGN_IN = '/sign-in';
/** What somebody who is not signed in may open. */
const OPEN = [SIGN_IN, '/auth/callback'];

// Runs before every page: refreshes the Supabase session cookies and sends anyone who is not
// signed in to the sign-in page. Whether they are on the Commotion team is checked on each page and
// action (see lib/auth.ts), and row-level security checks it again on every query.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anonKey } = readSupabaseEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const open = OPEN.includes(request.nextUrl.pathname);

  if (!signedIn && !open) {
    const target = request.nextUrl.clone();
    target.pathname = SIGN_IN;
    target.search = '';
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
