import Link from 'next/link';

/** Also inside the pages of the team, where the menu stays above it. */
export default function NotFound() {
  return (
    <div className="card">
      <h1>This page is not there</h1>
      <p className="muted">
        The address is wrong, or what it was about is gone. Choose a page in the menu, or go to the
        cafés.
      </p>
      <div className="form-actions">
        <Link href="/cafes" className="button secondary">
          Cafés
        </Link>
      </div>
    </div>
  );
}
