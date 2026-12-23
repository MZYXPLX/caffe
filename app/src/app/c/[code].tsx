// A printed one-time card's link, https://thecommotion.app/c/<code>, opened with the phone's camera or
// from the app's own scanner. Signed in, it asks the server at once and shows the punches landing.
// Signed out, sign-in comes first and then this page again. The answer always comes fresh from the
// server: a retry with the same code gives this person the first answer again, never the punches twice.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import {
  PrintedCardAdded,
  PrintedCardProblem,
  PrintedCardWaiting,
} from '../../components/checkIn/PrintedCardView';
import { SuccessView } from '../../components/checkIn/SuccessView';
import { signInHref } from '../../components/SignInGate';
import { takePrintedCard, type PrintedCardResult } from '../../data';
import { useAskNotifications } from '../../lib/askNotifications';
import { useAuth } from '../../lib/auth';
import { haptics } from '../../lib/haptics';
import {
  cardCodeOf,
  cardLinkPath,
  cardProblem,
  NO_CARD_ANSWER,
  SCAN_CARD,
} from '../../lib/printedCard';
import { cardHref, rewardHref } from '../../lib/wallet';

type Answer = PrintedCardResult | { status: 'no_answer' };

export default function PrintedCardLink() {
  // `at` is new each time the preview page opens a card, so the page starts over.
  const { code, at } = useLocalSearchParams<{ code?: string; at?: string }>();
  const { status } = useAuth();
  const read = cardCodeOf(code);
  if (status === 'loading') return <PrintedCardWaiting />;
  if (status === 'signedOut') {
    return <Redirect href={signInHref(read ? cardLinkPath(read) : undefined)} />;
  }
  return <TakeCard key={`${read} ${at}`} code={read} />;
}

function TakeCard({ code }: { code: string | null }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  // A link that holds no card's code is not worth a try at the server.
  const [answer, setAnswer] = useState<Answer | null>(code ? null : { status: 'not_a_card' });
  const askNotifications = useAskNotifications();

  useEffect(() => {
    if (!code) return;
    let active = true;
    takePrintedCard(code)
      .catch((): Answer => ({ status: 'no_answer' }))
      .then((given) => {
        if (!active) return;
        if (given.status !== 'added') haptics.warning();
        setAnswer(given);
      });
    return () => {
      active = false;
    };
  }, [code, tries]);

  const retry = useCallback(() => {
    setAnswer(null);
    setTries((n) => n + 1);
  }, []);
  // Opened from the phone's camera there is nothing behind it.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

  if (!answer) return <PrintedCardWaiting />;
  if (answer.status === 'signed_out') {
    return <Redirect href={signInHref(code ? cardLinkPath(code) : undefined)} />;
  }
  if (answer.status === 'added') {
    const { visit, cafe } = answer;
    const done = () => {
      leave();
      askNotifications();
    };
    return visit ? (
      <SuccessView
        visit={visit}
        onDone={done}
        onSeeReward={() => router.dismissTo(rewardHref(visit.cafe.id) as Href)}
      />
    ) : (
      <PrintedCardAdded
        cafeName={cafe.name}
        onSeeCard={() => router.dismissTo(cardHref(cafe.id) as Href)}
        onClose={done}
      />
    );
  }
  const lost = answer.status === 'no_answer';
  return (
    <PrintedCardProblem
      problem={answer.status === 'no_answer' ? NO_CARD_ANSWER : cardProblem(answer)}
      offline={lost}
      onRetry={retry}
      onScan={() => router.replace(SCAN_CARD as Href)}
      onClose={leave}
    />
  );
}
