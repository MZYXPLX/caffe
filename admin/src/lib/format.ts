// Display formats from the copy rules: 13 Dec 2026, +92 300 1234567.

export { formatE164 } from './phone';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/** 2026-12-13T09:00:00Z as 13 Dec 2026, in Lahore time. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});

/** 2026-12-13T09:00:00Z as 13 Dec 2026, 2:00 pm, in Lahore time. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : `${dateFormat.format(date)}, ${timeFormat.format(date).toLowerCase()}`;
}
