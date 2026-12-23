// Printed one-time cards at the counter (docs/contracts/one-time-cards.md): one scanned card, set to
// the drinks on the bill and switched on; what to do with it then; the cards that are on or were just
// used; and taking a used card's punches back. Not on the design sheet: made of the scan's own parts.
import { Check, Info, Undo2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  canUndoCard,
  printedName,
  cardStanding,
  cardUndoTitle,
  drinkCount,
  untilText,
  type CardList,
  type StaffCard,
} from '../../lib/staffCards';
import { formatTime, undoMinutesLeft } from '../../lib/staffCopy';
import { useCounterNow } from '../../lib/counterSource';
import { space } from '../../theme';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, Heading, Stepper, Text } from '../ui';
import { NoteBox, StaffPage, type StaffScreen } from './StaffFrame';
import type { AddOutcome } from './ScanResult';
import type { UndoOutcome } from './PunchesAdded';

/** One call at a time, however fast the taps, and Back waits for its answer. */
function useSending<What extends string>() {
  const [working, setWorking] = useState<What | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  useCounterBack(working ? () => {} : null);
  async function send<T>(what: What, call: () => Promise<T>): Promise<T | undefined> {
    if (busy.current) return undefined;
    busy.current = true;
    setWorking(what);
    setError(null);
    const outcome = await call();
    busy.current = false;
    setWorking(null);
    return outcome;
  }
  return { working, error, setError, send };
}

type Calls = {
  /** Returns something only when the barista should stay and try again. */
  onSwitchOff: () => Promise<{ message: string } | undefined>;
  onDone: () => void;
};

/** A card just scanned: the drinks, then on. Scan to done is two taps, as for a customer. */
export function PrintedCardSet({
  card,
  maxDrinks,
  startDrinks,
  onSwitchOn,
  onSwitchOff,
  onDone,
  ...screen
}: StaffScreen &
  Calls & {
    card: StaffCard;
    maxDrinks: number;
    /** Drinks to start on, for a board of the preview page. */
    startDrinks?: number;
    onSwitchOn: (drinks: number) => Promise<AddOutcome | undefined>;
  }) {
  const isOn = card.state === 'on';
  const [max, setMax] = useState(maxDrinks);
  const [drinks, setDrinks] = useState(() => Math.min(startDrinks ?? card.drinks ?? 1, maxDrinks));
  const { working, error, setError, send } = useSending<'on' | 'off'>();

  async function switchOn() {
    const outcome = await send('on', () => onSwitchOn(drinks));
    if (!outcome) return;
    const { maxDrinks: allowed } = outcome;
    if (allowed) {
      setMax(allowed);
      setDrinks((value) => Math.min(value, allowed));
    }
    setError(outcome.message);
  }

  async function switchOff() {
    const outcome = await send('off', onSwitchOff);
    if (outcome) setError(outcome.message);
  }

  return (
    <StaffPage
      {...screen}
      arrive="rise"
      top={space[5]}
      gap={space[4]}
      testID="printed-card"
      close={{
        label: 'Cancel and scan again',
        disabled: working !== null,
        onPress: onDone,
        testID: 'printed-close',
      }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="printed-error" /> : null}
          <Button
            testID="printed-switch-on"
            size="staff"
            label={
              working === 'on'
                ? 'Switching on'
                : `${isOn ? 'Change to' : 'Switch on for'} ${drinkCount(drinks)}`
            }
            disabled={working !== null}
            onPress={switchOn}
          />
          {isOn ? (
            <Button
              testID="printed-switch-off"
              variant="secondary"
              size="staff"
              label={working === 'off' ? 'Switching off' : 'Switch off'}
              disabled={working !== null}
              onPress={switchOff}
            />
          ) : (
            <Button
              testID="printed-cancel"
              variant="quiet"
              size="staff"
              label="Cancel"
              disabled={working !== null}
              onPress={onDone}
            />
          )}
        </>
      }
    >
      <Card bordered padding="compact" style={styles.card}>
        <Heading level="cafeName">{printedName(card)}</Heading>
        <Body color="textMuted" tabular testID="printed-standing">
          {cardStanding(card)}
        </Body>
      </Card>
      <View style={styles.drinks}>
        <Text weight="semibold">Drinks on this bill</Text>
        <Stepper
          testID="drinks"
          size="large"
          value={drinks}
          max={max}
          onChange={(next) => {
            if (working) return;
            setDrinks(next);
            setError(null);
          }}
        />
        <Body small color="textMuted">
          One customer scans the card and gets a punch for every drink.
        </Body>
      </View>
    </StaffPage>
  );
}

/** It is on: hand it out. Switching it off is the undo, for as long as nobody has used it. */
export function PrintedCardOn({
  card,
  onSwitchOff,
  onDone,
  ...screen
}: StaffScreen & Calls & { card: StaffCard }) {
  const { working, error, setError, send } = useSending<'off'>();
  return (
    <StaffPage
      {...screen}
      top={space[5]}
      testID="printed-on"
      close={{ disabled: working !== null, onPress: onDone, testID: 'printed-close' }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="printed-error" /> : null}
          <Button
            testID="printed-switch-off"
            variant="secondary"
            size="staff"
            icon={Undo2}
            label={working ? 'Switching off' : 'Switch off'}
            disabled={working !== null}
            onPress={async () => {
              const outcome = await send('off', onSwitchOff);
              if (outcome) setError(outcome.message);
            }}
          />
          <Button
            testID="printed-next"
            size="staff"
            label="Scan next"
            disabled={working !== null}
            onPress={onDone}
          />
        </>
      }
    >
      <View accessibilityLiveRegion="polite">
        <NoteBox
          icon={Check}
          tone="pink"
          text={`${printedName(card)} is on for ${drinkCount(card.drinks ?? 1)}`}
        />
      </View>
      <Body
        tabular
      >{`Hand it out with the bill. It works once, until ${untilText(card.worksUntil)}.`}</Body>
      <Body color="textMuted">
        Wrong number of drinks? Scan the card again and change it, as long as nobody has used it.
      </Body>
    </StaffPage>
  );
}

/** The cards that are on, and those used in the last 12 hours, where their punches can be undone. */
export function PrintedCards({
  list,
  onOpenUndo,
  onSwitchOff,
  onDone,
  ...screen
}: StaffScreen & {
  list: CardList;
  onOpenUndo: (card: StaffCard) => void;
  onSwitchOff: (card: StaffCard) => Promise<{ message: string } | undefined>;
  onDone: () => void;
}) {
  const now = useCounterNow(true);
  const { working, error, setError, send } = useSending<string>();
  return (
    <StaffPage
      {...screen}
      testID="printed-cards"
      close={{ disabled: working !== null, onPress: onDone, testID: 'printed-close' }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="printed-error" /> : null}
          <Button
            size="staff"
            label="Back to the scanner"
            disabled={working !== null}
            onPress={onDone}
            testID="printed-back"
          />
        </>
      }
    >
      <Heading>Printed cards</Heading>
      {list.on.length + list.used.length === 0 ? (
        <Body color="textMuted" testID="printed-none">
          No card is on, and none was used in the last 12 hours. Scan a printed card to switch it
          on.
        </Body>
      ) : null}
      {list.on.length ? <Heading level="section">On now</Heading> : null}
      {list.on.map((card) => (
        <Card key={card.id} bordered padding="compact" style={styles.card}>
          <Text weight="semibold">{printedName(card)}</Text>
          <Body small color="textMuted" tabular>
            {cardStanding(card)}
          </Body>
          <Button
            testID={`printed-off-${card.number}`}
            accessibilityLabel={`Switch off ${printedName(card)}`}
            variant="secondary"
            size="staff"
            label={working === card.id ? 'Switching off' : 'Switch off'}
            disabled={working !== null}
            onPress={async () => {
              const outcome = await send(card.id, () => onSwitchOff(card));
              if (outcome) setError(outcome.message);
            }}
          />
        </Card>
      ))}
      {list.used.length ? <Heading level="section">Used</Heading> : null}
      {list.used.map((card) => {
        const left = undoMinutesLeft(Date.parse(card.usedAt ?? ''), now);
        return (
          <Card key={card.id} bordered padding="compact" style={styles.card}>
            <Text weight="semibold">{`${printedName(card)}, ${drinkCount(card.drinks ?? 1)}`}</Text>
            <Body small color="textMuted" tabular>
              {[
                card.customer ?? 'Commotion member',
                card.usedAt ? formatTime(Date.parse(card.usedAt)) : null,
                card.undone ? 'taken back' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Body>
            {canUndoCard(card, now) ? (
              <Button
                testID={`printed-undo-${card.number}`}
                accessibilityLabel={`Undo ${printedName(card)}, ${left} min left`}
                variant="secondary"
                size="staff"
                icon={Undo2}
                label={`Undo · ${left} min left`}
                disabled={working !== null}
                onPress={() => onOpenUndo(card)}
              />
            ) : null}
          </Card>
        );
      })}
    </StaffPage>
  );
}

/** Asks before the punches of a used card are taken back, and says why when they cannot be. */
export function PrintedCardUndo({
  card,
  onUndo,
  onDone,
  ...screen
}: StaffScreen & {
  card: StaffCard;
  onUndo: () => Promise<UndoOutcome | undefined>;
  onDone: () => void;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const { working, error, setError, send } = useSending<'undo'>();
  return (
    <StaffPage
      {...screen}
      testID="printed-undo"
      close={{ disabled: working !== null, onPress: onDone, testID: 'printed-close' }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="undo-error" /> : null}
          {why ? null : (
            <Button
              testID="printed-undo-yes"
              variant="destructive"
              size="staff"
              icon={Undo2}
              label={working ? 'Undoing' : 'Undo the punches'}
              disabled={working !== null}
              onPress={async () => {
                const outcome = await send('undo', onUndo);
                if (outcome?.final) setWhy(outcome.message);
                else if (outcome) setError(outcome.message);
              }}
            />
          )}
          <Button
            testID="printed-undo-keep"
            variant="secondary"
            size="staff"
            label={why ? 'Back to the scanner' : 'Keep the punches'}
            disabled={working !== null}
            onPress={onDone}
          />
        </>
      }
    >
      <Heading>{cardUndoTitle(card)}</Heading>
      <Body color="textMuted">
        The punches from this printed card are taken off, with any reward and XP they gave. The card
        stays used. You cannot redo this.
      </Body>
      {why ? <NoteBox icon={Info} tone="textMuted" text={why} testID="undo-refused" /> : null}
    </StaffPage>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[2],
  },
  drinks: {
    gap: 10,
  },
});
