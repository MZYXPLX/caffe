// The counter phone adds a customer by phone number. See handler.ts and supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handleAddCustomer } from './handler.ts';

// Supabase provides both to every edge function. The service role is needed for the admin API
// and for the add-customer SQL functions, which no client role may call.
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
  async createPhoneUser(authPhone) {
    const { error } = await supabase.auth.admin.createUser({ phone: authPhone, phone_confirm: false });
    return error ? { ok: false, reason: `${error.code ?? error.status ?? '?'}: ${error.message}` } : { ok: true };
  },
};

Deno.serve((request) => handleAddCustomer(request, { env: (name) => Deno.env.get(name), backend }));
