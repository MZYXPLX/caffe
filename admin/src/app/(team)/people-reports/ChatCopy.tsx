'use client';

import { useState, useTransition } from 'react';

import { formatDateTime } from '@/lib/format';

import { openChatReport, type OpenedCopy } from './actions';

const STATES = { ok: null, deleted: 'Deleted by its writer', removed: 'Removed by the team' };

/** The copy of one report about a message, closed until somebody opens it: each time is written down. */
export function ChatCopy({ reportId }: { reportId: string }) {
  const [opened, setOpened] = useState<OpenedCopy>({});
  const [pending, start] = useTransition();
  const { copy, links = {}, message } = opened;

  if (!copy) {
    return (
      <div className="stack">
        <p className="muted small">
          You see this message and up to 5 before and after it, as they were when it was reported. It
          is written down that you opened it.
        </p>
        {message ? (
          <p className="error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="form-actions">
          <button
            type="button"
            className="button secondary compact"
            disabled={pending}
            onClick={() => start(async () => setOpened(await openChatReport(reportId)))}
          >
            {pending ? 'One moment' : 'Open the message'}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      <ul className="report-list">
        {copy.messages.map((line, index) => (
          <li key={index}>
            <p className="muted small">
              {line.from?.name ?? 'Deleted account'}, {formatDateTime(line.at)}
              {STATES[line.state] ? `. ${STATES[line.state]}` : ''}
            </p>
            {line.reported ? <span className="chip warn">Reported</span> : null}
            {line.text ? <p className="review-text">{line.text}</p> : null}
            {line.photo ? (
              <div className="photo-row">
                {links[line.photo.path] ? (
                  // A link that lasts ten minutes, to a private file: nothing for the image service to resize.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={links[line.photo.path]}
                    alt={`Photo sent by ${line.from?.name ?? 'a deleted account'}`}
                  />
                ) : (
                  <p className="muted small">The photo did not load.</p>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="muted small">
        Opened by{' '}
        {copy.opened
          .map(({ by, at }) => `${by ?? 'somebody who left'}, ${formatDateTime(at)}`)
          .join('; ')}
      </p>
    </div>
  );
}
