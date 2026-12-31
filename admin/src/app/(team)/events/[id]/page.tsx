import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/auth';
import {
  cameLine,
  cancelledLine,
  doorKnown,
  eventStateLabel,
  isOpen,
  markedLine,
  type TeamEventDetail,
} from '@/lib/events';
import { formatDateTime } from '@/lib/format';
import { rupees } from '@/lib/paidEvents';

import { cancelEvent } from '../actions';
import { CancelForm } from './CancelForm';

export const metadata: Metadata = { title: 'Event · Commotion admin' };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { data, error } = await supabase.rpc('team_event', { p_event_id: id });
  if (error?.code === 'P0002') notFound();
  if (error || !data) {
    return (
      <div className="card">
        <p className="error" role="alert">
          Could not load the event. Reload the page to try again.
        </p>
      </div>
    );
  }
  const event = data as unknown as TeamEventDetail;
  const waiting = [
    event.waitlist > 0 ? `${event.waitlist} on the waitlist` : null,
    event.asking > 0 ? `${event.asking} asking to join` : null,
    event.paying > 0 ? `${event.paying} paying` : null,
  ].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div>
          <p>
            <Link href="/events">Events</Link>
          </p>
          <h1>{event.title}</h1>
          <p className="muted">
            <Link href={`/communities/${event.community.id}`}>{event.community.name}</Link>,{' '}
            {eventStateLabel(event.state)}
          </p>
        </div>
      </div>

      <section className="card">
        <h2>The event</h2>
        <p>
          {formatDateTime(event.starts_at)} to {formatDateTime(event.ends_at)}
        </p>
        <p>
          <Link href={`/cafes/${event.cafe.id}`}>{event.cafe.name}</Link>, {event.cafe.area},{' '}
          {event.cafe.city}
          {event.cafe.has_card ? '' : '. No punch card'}
        </p>
        <p className="muted small">{event.address}</p>
        {event.description ? <p>{event.description}</p> : null}
        <p>
          {event.going} of {event.capacity} going
          {waiting.length > 0 ? `, ${waiting.join(', ')}` : ''}.
        </p>
        <p className="muted small">
          {event.price === null ? 'Free' : `Paid, ${rupees(event.price)}`}.{' '}
          {event.audience === 'women' ? 'Women only' : 'Open to everybody'}.{' '}
          {event.approval ? 'The hosts approve who goes' : 'Anyone can take a place'}. Walk-ins{' '}
          {event.walk_ins ? 'on' : 'off'}.
        </p>
      </section>

      <section className="card">
        <h2>Hosts</h2>
        {event.hosts.length === 0 ? <p className="empty">Nobody.</p> : null}
        <ul className="report-list">
          {event.hosts.map((host) => (
            <li key={host.id}>
              <p>{host.name}</p>
              <p className="muted small">{host.role === 'organiser' ? 'Organiser' : 'Co-host'}</p>
            </li>
          ))}
        </ul>
      </section>

      {doorKnown(event) ? (
        <section className="card">
          <h2>Who came</h2>
          <p>{cameLine(event)}</p>
          {event.marked_by.length > 0 ? (
            <>
              <ul className="report-list">
                {event.marked_by.map((host) => (
                  <li key={host.id ?? 'gone'}>
                    <p>{markedLine(host)}</p>
                  </li>
                ))}
              </ul>
              <p className="muted small">
                By hand is without a ticket. Hosts can do it until 24 hours after the end, and it
                gives no double punch.
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      {event.run.length > 0 ? (
        <section className="card">
          <h2>The run</h2>
          <ul className="report-list">
            {event.run.map((one) => (
              <li key={one.id}>
                <p>
                  {one.id === event.id ? (
                    <strong>{formatDateTime(one.starts_at)}</strong>
                  ) : (
                    <Link href={`/events/${one.id}`}>{formatDateTime(one.starts_at)}</Link>
                  )}
                </p>
                <p className="muted small">
                  {eventStateLabel(one.state)}, {one.going} going
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {event.cancelled ? (
        <section className="card">
          <h2>Cancelled</h2>
          <p>{cancelledLine(event.cancelled)}</p>
          {event.cancelled.reason ? <p>Reason: {event.cancelled.reason}</p> : null}
        </section>
      ) : null}

      {isOpen(event.state) || (event.run_left ?? 0) > 0 ? (
        <section className="card">
          <h2>Cancel</h2>
          <CancelForm action={cancelEvent.bind(null, event.id)} event={event} />
        </section>
      ) : null}
    </>
  );
}
