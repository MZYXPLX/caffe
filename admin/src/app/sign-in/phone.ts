import type { AdminSupabase } from '@/lib/supabase/server';

/** Whether this server still takes phone codes: the switch the app follows too. Off when unsure. */
export async function phoneCodesOn(supabase: AdminSupabase): Promise<boolean> {
  const { data } = await supabase.rpc('sign_in_options');
  return (data as { phone?: unknown } | null)?.phone === true;
}
