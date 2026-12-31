// After sharing. "Sana has your punch" (10.10): who got what and where, and the person's card as it is now.
// And the end of a check-in (9.3) that was shared from: the punches that were added, with the card as it is
// since, because the cups that landed there are no longer true.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

import type { CheckInVisit, ShareDone } from '../../data';
import { clock } from '../../lib/dates';
import { sharedWords } from '../../lib/friends';
import { space } from '../../theme';
import { CardCount, rewardLine } from '../checkIn/CardCount';
import { successHeadline, SuccessLayout } from '../checkIn/SuccessView';
import type { SceneCafe } from '../home/HomeScene';
import { Button, Heading, PunchCups, Text } from '../ui';
import { ShareScene, styles } from './ShareScene';

export function ShareDoneView({
  made,
  cafe,
  look,
  onDone,
}: {
  made: ShareDone;
  cafe: string;
  /** The café to draw; null until its look is known. */
  look: SceneCafe | null;
  /** Where it was shared from. */
  onDone: () => void;
}) {
  const { title, where, told } = sharedWords(made.shares, cafe);
  const spoken = `${title}. ${where}. ${told}`;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);
  return (
    <ShareScene
      testID="share-done"
      cafe={look}
      people={made.shares.map((share) => share.person)}
      onClose={onDone}
      foot={
        <Button
          variant="secondary"
          label="Done"
          onPress={onDone}
          style={styles.onStreet}
          testID="share-done-back"
        />
      }
    >
      <View style={styles.status}>
        <Heading level="headline" style={styles.centred}>
          {title}
        </Heading>
        <Text weight="semibold" style={styles.centred} testID="share-done-where">
          {where}
        </Text>
        <Text variant="small" style={styles.centred}>
          {told}
        </Text>
      </View>
      <OwnCard {...made.card} cafe={cafe} />
    </ShareScene>
  );
}

function OwnCard({ punches, slots, cafe }: { punches: number; slots: number; cafe: string }) {
  return (
    <View
      style={{ gap: space[3] }}
      accessible
      accessibilityLabel={`Your ${cafe} card, ${punches} of ${slots}, ${rewardLine(punches, slots)}`}
      testID="share-own-card"
    >
      <PunchCups have={punches} total={slots} tile={48} />
      <CardCount punches={punches} slots={slots} testID="share-own-count" />
    </View>
  );
}

/** 9.3 once `given` of its punches went to friends: nothing lands again, and the way to share is gone. */
export function ShareAfterScan({
  visit,
  given,
  onDone,
}: {
  visit: CheckInVisit;
  given: number;
  onDone: () => void;
}) {
  const [still] = useState(() => ({
    appear: makeMutable(1),
    settle: makeMutable<number>(1),
    cups: [],
    reward: makeMutable(1),
    offer: makeMutable(1),
    landed: true,
    reduceMotion: true,
  }));
  const added = visit.punches + (visit.perkPunches ?? 0);
  const { slots, punchesBefore } = visit.card;
  const shared =
    given < added ? `You shared ${given} of them.` : `You shared ${given === 1 ? 'it' : 'them'}.`;
  return (
    <View style={styles.screen} testID="check-in-shared">
      <SuccessLayout
        visit={visit}
        pin="cup"
        motion={still}
        onClose={onDone}
        footer={
          <Button
            variant="secondary"
            label="Done"
            onPress={onDone}
            style={styles.onStreet}
            testID="success-done"
          />
        }
      >
        <View style={styles.status}>
          <Heading level="headline" style={styles.centred}>
            {successHeadline(visit)}
          </Heading>
          <Text weight="semibold" style={styles.centred}>
            {visit.cafe.name}
          </Text>
          <Text variant="small" style={styles.centred}>
            {`Added by ${visit.confirmedBy}, ${clock(new Date(visit.at))}. ${shared}`}
          </Text>
        </View>
        <OwnCard
          punches={Math.max(0, punchesBefore + added - given)}
          slots={slots}
          cafe={visit.cafe.name}
        />
      </SuccessLayout>
    </View>
  );
}
