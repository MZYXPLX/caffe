// The proof of a payment. See handler.ts and supabase/README.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { type Backend, handlePaymentProof } from './handler.ts';

// Supabase provides these to every edge function.
const url = Deno.env.get('SUPABASE_URL') ?? '';
const options = { auth: { persistSession: false, autoRefreshToken: false } };
// The service role stores the file, because no client may, and says that it is there.
const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', options);

const backend: Backend = {
  async start(eventId, authorization, apikey) {
    // With the person's own token, so that the database sees who asks.
    const person = createClient(url, apikey ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      ...options,
      global: { headers: { Authorization: authorization } },
    });
    const { data, error } = await person.rpc('start_payment_proof', { p_event_id: eventId });
    return { data, error };
  },
  async put(path, bytes) {
    const { error } = await service.storage
      .from('payment-proofs')
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    return { error: error ? { message: error.message } : null };
  },
  async finish(id, path) {
    const { data, error } = await service.rpc('finish_payment_proof', { p_payment_id: id, p_path: path });
    return { data, error };
  },
};

Deno.serve((request) => handlePaymentProof(request, { backend }));
