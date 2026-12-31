import { withdrawRoleLink } from '@/app/(team)/role-links/actions';
import { RowAction } from '@/components/RowAction';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  LINK_ROLE_LABELS,
  LINK_STATE_LABELS,
  type LinkTarget,
  type RoleLink,
} from '@/lib/roleLinks';

/** The links made for a café, a community or the team. Never the codes: nobody can read them again. */
export function RoleLinkList({
  target,
  links,
}: {
  target: LinkTarget;
  /** Null when they could not be loaded. */
  links: RoleLink[] | null;
}) {
  if (!links) {
    return (
      <p className="error" role="alert">
        Could not load the one-time links. Reload the page to try again.
      </p>
    );
  }
  if (links.length === 0) return <p className="empty">No one-time links yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Link for</th>
            <th scope="col">Made by</th>
            <th scope="col">Works until</th>
            <th scope="col">State</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {links.map((link) => (
            <tr key={link.id}>
              <td data-label="Link for">
                {link.name}
                <br />
                <span className="muted small">{LINK_ROLE_LABELS[link.role]}</span>
              </td>
              <td data-label="Made by">
                {link.made_by ?? <span className="muted">Name not known</span>}
                <br />
                <span className="muted small">{formatDate(link.made_at)}</span>
              </td>
              <td data-label="Works until" className="small">
                {formatDateTime(link.expires_at)}
              </td>
              <td data-label="State">
                <LinkState link={link} />
              </td>
              <td className="actions">
                {link.state === 'open' ? (
                  <RowAction
                    action={withdrawRoleLink.bind(null, target, link.id)}
                    label="Withdraw"
                    variant="danger"
                    confirm={`Withdraw the link for ${link.name}? It stops working at once.`}
                  />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LinkState({ link }: { link: RoleLink }) {
  const label = LINK_STATE_LABELS[link.state];
  if (link.state === 'open') return <span className="chip warn">{label}</span>;
  return (
    <>
      <span className="chip">{label}</span>
      {link.state === 'used' ? (
        <p className="small">
          {link.used_by ? `By ${link.used_by}` : 'By an account with no name, or deleted since'}
          {link.used_at ? `, ${formatDateTime(link.used_at)}` : ''}
        </p>
      ) : null}
      {link.state === 'withdrawn' && link.withdrawn_at ? (
        <p className="small muted">{formatDateTime(link.withdrawn_at)}</p>
      ) : null}
    </>
  );
}
