// Sends the pushes waiting in private.push_outbox. See handler.ts and "Pushes" in supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleSendPushes } from './handler.ts';

// Supabase provides both to every edge function. Only the service role may call the push functions.
const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const backend: Backend = {
  async rpc(name, args) {
    const { data, error } = await supabase.rpc(name, args);
    return { data, error: error ? { code: error.code, message: error.message } : null };
  },
};

Deno.serve((request) => handleSendPushes(request, { env: (name) => Deno.env.get(name), backend }));
