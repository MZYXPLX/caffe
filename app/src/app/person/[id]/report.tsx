// Report a person or a photo (7.20), then Report sent (7.21). Done goes back to where they were
// before the person page.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { useState } from 'react';

import { ReportPersonOutline } from '../../../components/outlines/people';
import { MessageScreen, Middle, PeopleScreen, PeopleTop } from '../../../components/people/parts';
import {
  PersonReportSentView,
  PersonReportView,
  type PersonReport,
} from '../../../components/people/PersonReportView';
import { ReadFailed } from '../../../components/states';
import { peopleData, usePersonPage } from '../../../data';

export default function ReportPersonScreen() {
  const router = useRouter();
  const {
    id,
    photo,
    sent: sentBoard,
  } = useLocalSearchParams<{
    id: string;
    /** Boards: the photo picked, from 1, and a report that was sent. */
    photo?: string;
    sent?: string;
  }>();
  const loaded = usePersonPage(id);
  const page = loaded.status === 'ready' && loaded.data?.state === 'open' ? loaded.data : null;
  // Kept: hiding the person, or a report that takes the photo down, changes the page underneath.
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  const leave = () => (router.canDismiss() ? router.dismiss(2) : router.replace('/' as Href));

  const send = async ({ photoId, reason, note }: PersonReport) => {
    setBusy(true);
    setError(null);
    const done = await (
      photoId === null
        ? peopleData().reportPerson(id, reason, note)
        : peopleData().reportPhoto(photoId, reason, note)
    ).catch(() => null);
    setBusy(false);
    if (done?.ok) setSent(page?.name ?? '');
    else setError('Could not send. Try again');
  };
  const hide = async () => {
    setBusy(true);
    setError(null);
    const done = await peopleData()
      .hide(id)
      .catch(() => null);
    setBusy(false);
    if (done?.ok) leave();
    else setError('Could not save. Try again.');
  };

  const name = sent ?? (sentBoard ? (page?.name ?? null) : null);
  if (name !== null) {
    return (
      <PersonReportSentView
        name={name}
        hiding={busy}
        error={error}
        onDone={leave}
        onHide={() => void hide()}
      />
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
      startPhoto={photo ? Number(photo) : null}
      sending={busy}
      error={error}
      onClose={back}
      onSend={(report) => void send(report)}
    />
  );
}
