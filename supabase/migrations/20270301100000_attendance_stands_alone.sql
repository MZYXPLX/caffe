-- Attendance stands by itself (piece 5b, D148): the host says who came, not a barista. One row for each event and
-- person, with no visit, no punch and no XP behind it. What a barista recorded before counts as a scan; who set it is
-- not known there. docs/contracts/door.md.

alter table public.event_attendance alter column visit_id drop not null;

alter table public.event_attendance
  add column how text not null default 'scan',
  add column set_by uuid references public.users (id) on delete set null,
  add column try_id uuid,
  add constraint event_attendance_how_check check (how in ('scan', 'hand'));

create unique index event_attendance_try_idx on public.event_attendance (event_id, try_id) where try_id is not null;
create index event_attendance_set_by_idx on public.event_attendance (set_by) where set_by is not null;

comment on table public.event_attendance is 'One row for each event and person who came. Written by scan_ticket and mark_guest.';
comment on column public.event_attendance.how is 'scan: a host scanned the ticket. hand: a host marked the person in the list.';
comment on column public.event_attendance.set_by is 'The host who did it. Empty for old rows and once that account is gone.';
comment on column public.event_attendance.try_id is 'The phone''s own id for one reading, so a lost answer can be asked for again.';
