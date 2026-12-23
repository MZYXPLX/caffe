// Supabase Auth "Send SMS" hook. See supabase/README.md for setup and the env names.
import { handleSendSms } from './handler.ts';

/** The switch in private.sign_in_settings, as the app reads it. */
async function phoneCodesOn(): Promise<boolean> {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/sign_in_options`, {
    method: 'POST',
    headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '', 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(3000),
  });
  return response.ok && (await response.json()).phone === true;
}

Deno.serve((request) => handleSendSms(request, { env: (name) => Deno.env.get(name), phoneCodesOn }));
