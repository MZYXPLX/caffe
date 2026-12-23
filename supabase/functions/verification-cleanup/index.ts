// Deletes the verification videos and pictures that have to go. See handler.ts and supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleCleanup } from './handler.ts';

// Supabase provides both to every edge function. Storage lets only the service role delete without a
// person who is signed in.
const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const backend: Backend = {
  async due() {
    const { data, error } = await supabase.rpc('verification_files_to_delete');
    return { data, error };
  },
  async remove(bucket, paths) {
    const { error } = await supabase.storage.from(bucket).remove(paths);
    return { error };
  },
  async checked(ids, failure) {
    const { data, error } = await supabase.rpc('verification_files_checked', { p_ids: ids, p_error: failure });
    return { data, error };
  },
};

Deno.serve((request) => handleCleanup(request, backend));
