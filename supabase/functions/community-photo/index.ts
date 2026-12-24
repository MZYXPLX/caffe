// The photos and the mark of a community. See handler.ts and supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleCommunityPhoto } from './handler.ts';

// Supabase provides these to every edge function.
const url = Deno.env.get('SUPABASE_URL') ?? '';
const options = { auth: { persistSession: false, autoRefreshToken: false } };
// The service role stores the file, because no client may, and says that it is there.
const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', options);

const backend: Backend = {
  async start(communityId, kind, authorization, apikey) {
    // With the person's own token, so that the database sees who asks.
    const person = createClient(url, apikey ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      ...options,
      global: { headers: { Authorization: authorization } },
    });
    const { data, error } = await person.rpc('start_community_picture', {
      p_community_id: communityId,
      p_kind: kind,
    });
    return { data, error };
  },
  async put(path, bytes) {
    const { error } = await service.storage
      .from('community-pictures')
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    return { error: error ? { message: error.message } : null };
  },
  async finish(path) {
    const { data, error } = await service.rpc('finish_community_picture', { p_path: path });
    return { data, error };
  },
};

Deno.serve((request) => handleCommunityPhoto(request, { backend }));
