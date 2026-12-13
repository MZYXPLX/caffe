// Supabase Auth "Send SMS" hook. See supabase/README.md for setup and the env names.
import { handleSendSms } from './handler.ts';

Deno.serve((request) => handleSendSms(request, { env: (name) => Deno.env.get(name) }));
