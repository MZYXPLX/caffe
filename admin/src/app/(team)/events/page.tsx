import type { Metadata } from 'next';
import Link from 'next/link';

import { Pages } from '@/components/Pages';
import { requireAdmin } from '@/lib/auth';
import { PAGE_SIZE } from '@/lib/cardAsks';
import { doorKnown, eventStateLabel, type TeamEvent, type TeamEventList } from '@/lib/events';
import { formatDateTime } from '@/lib/format';
import { wholeNumber } from '@/lib/validation/form';

export const metadata: Metadata = { title: 'Events · Commotion admin' };

function Row({ event }: { event: TeamEvent }) {
  return (
    <tr>
      <td data-label="Event">
        <Link href={`/events/${event.id}`}>{event.title}</Link>
        <div className="chip-row">
          {event.run_left !== null ? <span className="chip">Part of a run</span> : null}
          {event.price !== null ? <span className="chip">Paid</span> : null}
        </div>
      </td>
      <td data-label="Community">{event.community.name}</td>
      <td data-label="Day and time">{formatDateTime(event.starts_at)}</td>
      <td data-label="Café">
        {event.cafe.name}, {event.cafe.area}
        {event.cafe.has_card ? null : <div className="muted small">No punch card</div>}
      </td>
      <td data-label="Going" className="num">
        {event.going} of {event.capacity}
      </td>
      <td data-label="Came" className="num">
        {doorKnown(event) ? event.came : null}
        {event.by_hand > 0 ? <div className="muted small">{event.by_hand} by hand</div> : null}
      </td>
      <td data-label="State">{eventStateLabel(event.state)}</td>
    </tr>
  );
}

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase } = await requireAdmin();
  const query = await searchParams;
  const find = typeof query.find === 'string' ? query.find.trim() : '';
  const without = query.without === 'card';
  const page = Math.max(1, wholeNumber(typeof query.page === 'string' ? query.page : '') ?? 1);
  const { data, error } = await supabase.rpc('team_events', {
    p_query: find,
    p_without_card: without,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const list = data as unknown as TeamEventList | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Events</h1>
          <p className="muted">What is on or to come, the soonest first. Then what was.</p>
        </div>
      </div>
      <section className="card">
        <form action="/events" className="form-actions" role="search">
          <input
            type="search"
            name="find"
            defaultValue={find}
            aria-label="Title, community or café"
            placeholder="Title, community or café"
          />
          <label>
            <input type="checkbox" name="without" value="card" defaultChecked={without} /> Only
            cafés without a punch card
          </label>
          <button type="submit" className="button secondary compact">
            Search
          </button>
        </form>
        {error || !list ? (
          <p className="error" role="alert">
            Could not load the events. Reload the page to try again.
          </p>
        ) : list.events.length === 0 ? (
          <p className="empty">No events found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Community</th>
                  <th scope="col">Day and time</th>
                  <th scope="col">Café</th>
                  <th scope="col">Going</th>
                  <th scope="col">Came</th>
                  <th scope="col">State</th>
                </tr>
              </thead>
              <tbody>
                {list.events.map((event) => (
                  <Row key={event.id} event={event} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list ? (
          <Pages
            path="/events"
            query={{ find, without: without ? 'card' : '' }}
            page={page}
            total={list.total}
          />
        ) : null}
      </section>
    </>
  );
}
