// What an organiser still has to do on a community that was just approved (13.13): add the mark,
// write About, propose the first event. Only for one that came from their own request.
import { useCommunityRequest, useOrganiser, type CommunityPage } from '../../data';

export type FirstStep = 'mark' | 'about' | 'event';
export type FirstSteps = Record<FirstStep, boolean>;

/**
 * Which are done; null for any other community, or once all are. `marks` false leaves the mark out:
 * real data has nowhere to keep one yet. It reads nothing for a page that has all of them.
 */
export function useFirstSteps(
  page: CommunityPage | null,
  marks: boolean,
): Partial<FirstSteps> | 'loading' | null {
  const id = page?.community.id;
  const hasEvent = page !== null && page.upcoming.length + page.past.length > 0;
  const missing =
    page !== null &&
    page.me.organiser &&
    (!page.community.about || !hasEvent || (marks && !page.community.mark));
  const asked = useCommunityRequest(missing);
  const request = asked.status === 'ready' ? asked.data : null;
  const fresh = missing && request?.status === 'approved' && request.communityId === id;
  // An event the café has not answered is proposed all the same, and only the organiser's list has it.
  const events = useOrganiser(fresh && !hasEvent ? id : undefined);
  if (missing && asked.status === 'loading') return 'loading';
  if (!fresh || !page) return null;
  if (events.status === 'loading') return 'loading';
  const proposed = events.status === 'ready' && (events.data?.events.length ?? 0) > 0;
  const steps = {
    ...(marks ? { mark: page.community.mark === true } : {}),
    about: page.community.about !== '',
    event: hasEvent || proposed,
  };
  return Object.values(steps).every(Boolean) ? null : steps;
}
