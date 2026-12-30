// Report a hangout, or somebody met in it (21.19), then Report sent (21.20). The hangout's own way to
// report a person: it works also for somebody who left or blocked this person since.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { NoHangout } from '../../../components/hangouts/parts';
import {
  HangoutReportView,
  type HangoutReport,
  type Reportable,
} from '../../../components/hangouts/ReportView';
import { useHangoutAct, useToHangouts } from '../../../components/hangouts/useHangoutAct';
import { useHidePerson } from '../../../components/hangouts/useHidePerson';
import { HangoutReportOutline } from '../../../components/outlines/hangouts';
import { PeopleTop } from '../../../components/people/parts';
import { PersonReportSentView } from '../../../components/people/PersonReportView';
import { signInHref } from '../../../components/SignInGate';
import { hangoutsData, useHangoutPage, useHangoutRequests } from '../../../data';
import { useAuthIfAny } from '../../../lib/auth';
import { HANGOUTS_PATH, NOT_AVAILABLE, reportPath } from '../../../lib/hangouts';

export default function ReportHangoutScreen() {
  const router = useRouter();
  const {
    id,
    person,
    sent: sentBoard,
  } = useLocalSearchParams<{
    id: string;
    person?: string;
    /** Boards: a report that was sent. */
    sent?: string;
  }>();
  const loaded = useHangoutPage(id);
  const requests = useHangoutRequests(id);
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const toTab = useToHangouts();
  const { act, busy, error } = useHangoutAct('Could not send. Try again.');
  // Kept: hiding them changes the page underneath.
  const [sent, setSent] = useState<{ person: Reportable | null } | null>(null);

  const page = loaded.status === 'ready' ? loaded.data : null;
  const waiting = requests.status === 'ready' ? (requests.data?.waiting ?? []) : [];
  const starter = page?.mine === 'starter' ? null : (page?.starter ?? null);
  const people = [...(starter ? [starter] : []), ...(page?.guests ?? []), ...waiting];
  const about = sent?.person ?? (sentBoard ? starter : null);
  const {
    hide,
    hiding,
    error: notHidden,
    sheet,
  } = useHidePerson({
    personId: about?.id ?? null,
    name: about?.name ?? '',
    hangoutId: id,
    onDone: toTab,
  });
  const back = () => (router.canGoBack() ? router.back() : router.replace(HANGOUTS_PATH as Href));

  if (sent || (sentBoard && page)) {
    return (
      <>
        <PersonReportSentView
          name={about?.name ?? null}
          hiding={hiding}
          error={notHidden}
          done="Back to Hangouts"
          onDone={toTab}
          onHide={() => void hide()}
        />
        {sheet}
      </>
    );
  }
  if (!page) {
    return (
      <NoHangout
        testID="hangout-report-page"
        status={loaded.status}
        outline={<HangoutReportOutline />}
        missing={NOT_AVAILABLE}
        onHangouts={toTab}
        top={<PeopleTop close title="Report" onBack={back} />}
        onSignIn={signedOut ? () => router.push(signInHref(reportPath(id))) : undefined}
        signInText="Sign in to send a report."
      />
    );
  }
  const send = ({ personId, reason, note }: HangoutReport) =>
    act(
      () =>
        personId
          ? hangoutsData().reportPerson(id, personId, reason, note)
          : hangoutsData().report(id, reason, note),
      // A report of the hangout is about who started it.
      () => setSent({ person: people.find((p) => p.id === personId) ?? starter }),
    );
  return (
    <HangoutReportView
      title={page.title}
      starter={starter?.name ?? null}
      people={people}
      startPerson={people.some((p) => p.id === person) ? person : null}
      yours={page.mine === 'starter'}
      sending={busy}
      error={error}
      onClose={back}
      onSend={(report) => void send(report)}
    />
  );
}
