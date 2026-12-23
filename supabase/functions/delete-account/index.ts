// Deletes the caller's account and ends its link with Apple. See handler.ts and supabase/README.md.
import { handleDeleteAccount } from './handler.ts';

Deno.serve((request) => handleDeleteAccount(request, { env: (name) => Deno.env.get(name) }));
