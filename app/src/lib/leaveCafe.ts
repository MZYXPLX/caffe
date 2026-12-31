// "I've left", said for the person when this phone goes on without their account (docs/contracts/check-in.md):
// friends would go on seeing them at the café, and nothing on this phone could end it any more.
import { atMost } from './atMost';
import type { TypedSupabaseClient } from './supabase';

/** How long signing out waits for it. */
export const LEAVE_WAIT_MS = 1500;

/** Never fails, and never takes longer than that: without internet the check-in ends by itself. */
export async function leaveCafe(client: TypedSupabaseClient): Promise<void> {
  const leave = async () => {
    const { data } = await client.auth.getSession();
    if (data.session) await client.rpc('leave_cafe');
  };
  await atMost(leave(), LEAVE_WAIT_MS);
}
