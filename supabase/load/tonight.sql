-- The three events begin in 25 minutes: hosts can scan, walk-ins are open, and the waitlist still moves up.
set session_replication_role = replica;
update public.events set starts_at = now() + interval '25 minutes', ends_at = now() + interval '3 hours'
 where id in (load.id('event', 20001), load.id('event', 20002), load.id('event', 20003));
