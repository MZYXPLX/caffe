'use client';

/** A page that broke. What went wrong is in the log of the server. */
export default function BrokenPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <div className="card">
        <h1>Something went wrong</h1>
        <p className="muted">Try again, or go back to the cafés.</p>
        <div className="form-actions">
          <button type="button" className="button" onClick={reset}>
            Try again
          </button>
          {/* A full load: what broke may still be in the browser. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/cafes" className="button secondary">
            Cafés
          </a>
        </div>
      </div>
    </main>
  );
}
