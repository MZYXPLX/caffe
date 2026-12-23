// A photo for the chat. See handler.ts and supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleChatPhoto } from './handler.ts';

// Supabase provides these to every edge function.
const url = Deno.env.get('SUPABASE_URL') ?? '';
const options = { auth: { persistSession: false, autoRefreshToken: false } };
// The service role stores the file, because no client may, and says that it is there.
const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', options);

const backend: Backend = {
  async start(authorization, apikey) {
    // With the person's own token, so that the database sees who asks.
    const person = createClient(url, apikey ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      ...options,
      global: { headers: { Authorization: authorization } },
    });
    const { data, error } = await person.rpc('start_chat_photo');
    return { data, error };
  },
  async put(path, bytes) {
    const { error } = await service.storage
      .from('chat-photos')
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    return { error: error ? { message: error.message } : null };
  },
  async finish(id, width, height) {
    const { data, error } = await service.rpc('finish_chat_photo', {
      p_photo_id: id,
      p_width: width,
      p_height: height,
    });
    return { data, error };
  },
};

Deno.serve((request) => handleChatPhoto(request, { backend }));
