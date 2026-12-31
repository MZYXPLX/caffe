// Report a person or a photo (7.20), then Report sent (7.21). Done goes back to where they were
// before the person page. Opened from a hangout, the report goes by it: that also works for somebody
// who left it, or blocked this person since.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { useState } from 'react';

import { useHidePerson } from '../../../components/hangouts/useHidePerson';
import { ReportPersonOutline } from '../../../components/outlines/people';
import {
  firstNameOf,
  MessageScreen,
  Middle,
  PeopleScreen,
  PeopleTop,
} from '../../../components/people/parts';
import {
  PersonReportSentView,
  PersonReportView,
  type PersonReport,
} from '../../../components/people/PersonReportView';
import { ReadFailed } from '../../../components/states';
import { hangoutsData, PAGE_LIMITS, peopleData, usePersonPage } from '../../../data';
import { failedText } from '../../../lib/connection';
import { ENOUGH_FOR_TODAY } from '../../../lib/dayLimit';

export default function ReportPersonScreen() {
  const router = useRouter();
  const {
    id,
    hangout,
    photo,
    sent: sentBoard,
  } = useLocalSearchParams<{
    id: string;
    hangout?: string;
    /** The photo it was opened from: its id. */
    photo?: string;
    /** Boards: a report that was sent. */
    sent?: string;
  }>();
  const loaded = usePersonPage(id);
  const page = loaded.status === 'ready' && loaded.data?.state === 'open' ? loaded.data : null;
  // Kept: hiding the person, or a report that takes the photo down, changes the page underneath.
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  const leave = () =>
    router.canDismiss() ? router.dismiss(2) : router.replace('/explore' as Href);
  const name = sent ?? (sentBoard ? (page?.name ?? null) : null);
  const hiding = useHidePerson({
    personId: id,
    name: firstNameOf(name ?? ''),
    hangoutId: hangout,
    onDone: leave,
  });

  const send = async ({ about, reason, note: written }: PersonReport) => {
    // The picture is no photo of the page, so it has no report of its own: the team reads which it is.
    const note = (about === 'picture' ? `The profile picture. ${written}` : written)
      .trim()
      .slice(0, PAGE_LIMITS.reportNote);
    setBusy(true);
    setError(null);
    const done = await (
      typeof about === 'object'
        ? peopleData().reportPhoto(about.photoId, reason, note)
        : hangout
          ? hangoutsData().reportPerson(hangout, id, reason, note)
          : peopleData().reportPerson(id, reason, note)
    ).catch(() => null);
    setBusy(false);
    if (done?.ok) setSent(page?.name ?? '');
    else
      setError(
        done?.reason === 'day' ? ENOUGH_FOR_TODAY : failedText('Could not send. Try again.'),
      );
  };

  if (name !== null) {
    return (
      <>
        <PersonReportSentView
          name={name}
          hiding={hiding.hiding}
          error={hiding.error}
          onDone={leave}
          onHide={() => void hiding.hide()}
        />
        {hiding.sheet}
      </>
    );
  }
  if (!page) {
    const top = <PeopleTop close title="Report" onBack={back} />;
    return loaded.status === 'ready' ? (
      <MessageScreen top={top} testID="person-report">
        <Middle icon={UserRound} title="There is nothing to report here" />
      </MessageScreen>
    ) : (
      <PeopleScreen top={top} testID="person-report">
        {loaded.status === 'loading' ? (
          <ReportPersonOutline />
        ) : (
          <ReadFailed plain needs="A person page needs" />
        )}
      </PeopleScreen>
    );
  }
  return (
    <PersonReportView
      page={page}
      startPhoto={photo ?? null}
      sending={busy}
      error={error}
      onClose={back}
      onSend={(report) => void send(report)}
    />
  );
}
