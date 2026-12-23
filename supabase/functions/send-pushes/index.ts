// Sends the pushes waiting in private.push_outbox. See handler.ts and "Pushes" in supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleSendPushes } from './handler.ts';

/** The database with the caller's own key: only the service role may call the push functions. */
function backendWith(key: string): Backend {
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    async rpc(name, args) {
      const { data, error, status } = await supabase.rpc(name, args);
      return { data, error: error ? { code: error.code, message: error.message, status } : null };
    },
  };
}

Deno.serve((request) => handleSendPushes(request, { env: (name) => Deno.env.get(name), backendWith }));
