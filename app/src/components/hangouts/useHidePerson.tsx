// Hiding somebody met in a hangout (21.20). It is for the person who hides alone, and takes nobody out
// of a hangout: when both are in this one, they are asked whether to part.
import { useState, type ReactNode } from 'react';

import { hangoutsData, peopleData, useHangoutPage } from '../../data';
import { failedText } from '../../lib/connection';
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';
import { SureSheet } from './parts';
import { useHangoutAct } from './useHangoutAct';

const NOT_SAVED = 'Could not save. Try again.';

export function useHidePerson({
  personId,
  name,
  hangoutId,
  onDone,
}: {
  personId: string | null;
  /** The first name. */
  name: string;
  hangoutId: string | null | undefined;
  /** They are hidden, and what is asked after it is answered. */
  onDone: () => void;
}): { hide: () => Promise<boolean>; hiding: boolean; error: string | null; sheet: ReactNode } {
  const loaded = useHangoutPage(hangoutId);
  const { act, busy, error: notDone, setError: clear } = useHangoutAct();
  const [hiding, setHiding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept from before: once hidden, they are not on the page any more.
  const [both, setBoth] = useState<{ title: string; name: string; yours: boolean } | null>(null);

  const page = loaded.status === 'ready' ? loaded.data : null;
  const isIn =
    page !== null &&
    (page.status === 'coming' || page.status === 'on') &&
    (page.guests.some((g) => g.id === personId) ||
      (page.mine === 'going' && page.starter?.id === personId));

  const hide = async () => {
    if (!personId) return false;
    setHiding(true);
    setError(null);
    const done = await peopleData()
      .hide(personId)
      .catch(() => null);
    setHiding(false);
    if (!done?.ok) {
      setError(done?.reason === 'day' ? ENOUGH_FOR_TODAY : failedText(NOT_SAVED));
      return false;
    }
    if (isIn && (page.mine === 'starter' || page.mine === 'going')) {
      setBoth({ title: page.title, name, yours: page.mine === 'starter' });
    } else onDone();
    return true;
  };
  const part = () =>
    act<unknown>(
      () =>
        both!.yours
          ? hangoutsData().remove(hangoutId!, personId!)
          : hangoutsData().leave(hangoutId!),
      () => {
        setBoth(null);
        onDone();
      },
    );
  return {
    hide,
    hiding,
    error,
    sheet: (
      <SureSheet
        visible={both !== null}
        testID="hide-part"
        title={both?.yours ? `Remove ${both.name} as well?` : 'Leave this hangout as well?'}
        body={
          both
            ? both.yours
              ? `You do not see ${both.name} any more, but ${both.name} is still going to ${both.title}.`
              : `You do not see ${both.name} any more, but you are both still going to ${both.title}.`
            : ''
        }
        yes={both?.yours ? `Remove ${both.name}` : 'Leave the hangout'}
        no={both?.yours ? 'Keep them in it' : 'Stay in it'}
        busy={busy}
        error={notDone}
        onYes={() => void part()}
        onNo={() => {
          clear(null);
          setBoth(null);
          onDone();
        }}
      />
    ),
  };
}
