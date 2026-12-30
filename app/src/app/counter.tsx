// Counter mode (D44): the café's shared counter phone. No tab bar; the burgundy staff band shows
// "Staff mode" and the café name. A barista taps their name and enters their PIN, which opens a
// shift (components/staff); End shift, 10 minutes without a touch or 12 hours lock the phone back
// to the name list. The screens are in components/counter (canvas 19a to 20b).
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { NameList, type StaffList } from '../components/counter/NameList';
import { PinStep } from '../components/counter/PinStep';
import { TurnedOff, TurnOffOwners } from '../components/counter/TurnOff';
import { useCounterBack } from '../components/counter/useCounterBack';
import { ShiftFlow } from '../components/staff/ShiftFlow';
import {
  fetchCounterStaff,
  turnOffCounter,
  unlockCounter,
  type CounterConfig,
  type CounterStaffMember,
} from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import type { CounterShift } from '../lib/counterShift';
import type { CounterSource } from '../lib/counterSource';
import { previewCounter, previewStaff, type CounterPreview } from '../lib/preview';
import { useIdleLock } from '../lib/useIdleLock';

export default function CounterScreen() {
  const { mode, config, source, shifts } = useCounter();
  const params = useLocalSearchParams<{
    staff?: string;
    pin?: string;
    preview?: string;
    shift?: string;
    at?: string;
  }>();
  // A board of the preview page opens the name list its own way once: not again after a shift, nor
  // on the next counter phone when the world starts again. Its shift opens its own way once too.
  const { at } = params;
  const [openedAt, setOpenedAt] = useState<string>();
  const onOpened = useCallback(() => setOpenedAt(at), [at]);
  const [startedAt, setStartedAt] = useState<string>();
  const onStarted = useCallback(() => setStartedAt(at), [at]);
  // The counter gate moves the app off this screen when the phone is not a counter.
  if (mode !== 'on' || !source) return null;
  if (shifts.shift) {
    return (
      <ShiftFlow
        key={shifts.shift.token}
        source={source}
        shift={shifts.shift}
        cafeId={config.cafeId}
        cafeName={config.cafeName}
        cardName={config.cafeShortName}
        lastVisit={shifts.lastVisit}
        onLastVisit={shifts.setLastVisit}
        unanswered={shifts.unanswered}
        onUnanswered={shifts.setUnanswered}
        onActivity={shifts.poke}
        onEndShift={() => shifts.endShift('ended')}
        onShiftGone={shifts.endShift}
        start={at === startedAt ? {} : previewStaff(params.shift)}
        onStarted={onStarted}
      />
    );
  }
  return (
    <Locked
      key={`${config.deviceId} ${at ?? ''}`}
      source={source}
      config={config}
      shifts={shifts}
      start={at === openedAt ? {} : previewCounter(params)}
      onOpened={onOpened}
    />
  );
}

type Step =
  | { name: 'list' }
  | { name: 'pin'; member: CounterStaffMember; tryPin?: string }
  /** No member while it is not known which owner, or when there is only one. */
  | { name: 'turnOff'; member?: CounterStaffMember };

/** The locked phone: the name list, one person's PIN, and the way to turn counter mode off. */
function Locked({
  source,
  config,
  shifts,
  start,
  onOpened,
}: {
  source: CounterSource;
  config: CounterConfig;
  shifts: CounterShift;
  /** Where a board of the preview page opens it. Empty in production. */
  start: CounterPreview;
  onOpened: () => void;
}) {
  const { renameCafe, leave } = useCounter();
  const { openShift, setNotice } = shifts;
  const [opening] = useState(start);
  useEffect(onOpened, [onOpened]);
  const [step, setStep] = useState<Step>(opening.turnOff ? { name: 'turnOff' } : { name: 'list' });
  const [list, setList] = useState<StaffList | { status: 'revoked' }>({ status: 'loading' });
  const [asked, setAsked] = useState(0);
  // Until when each person is blocked, as the server last said. Coming back to a name keeps it.
  const [blocks, setBlocks] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    void fetchCounterStaff(source, config.secret).then((result) => {
      if (!active) return;
      if (result.ok) {
        renameCafe(result.cafeName, result.shortName);
        setList({ status: 'ready', staff: result.staff, look: result.look });
        const member = result.staff.find((s) => s.id === opening.staffId);
        if (member && asked === 0) setStep({ name: 'pin', member, tryPin: opening.pin });
        if (opening.notice && asked === 0) setNotice(opening.notice);
      } else {
        setList({ status: result.kind === 'notCounter' ? 'revoked' : 'error' });
      }
    });
    return () => {
      active = false;
    };
  }, [source, config.secret, renameCafe, asked, opening, setNotice]);

  const askAgain = useCallback(() => {
    setList({ status: 'loading' });
    setAsked((n) => n + 1);
  }, []);
  /** The name list, fetched again so staff changes show. */
  const ask = useCallback(() => {
    setStep({ name: 'list' });
    askAgain();
  }, [askAgain]);

  const open = (next: Step) => {
    setNotice(null);
    setStep(next);
  };
  const toList = () => open({ name: 'list' });

  // A name left on the pad, or the turn-off page, goes back to the list too.
  const poke = useIdleLock({
    active: step.name !== 'list' && list.status !== 'revoked',
    onIdle: () => {
      ask();
      setNotice('idle');
    },
    clock: source,
  });
  // Several owners: from the PIN of one, back to the names of all.
  const back = step.name === 'turnOff' && step.member ? () => open({ name: 'turnOff' }) : toList;
  useCounterBack(step.name === 'list' || list.status === 'revoked' ? null : back);

  const { cafeName } = config;
  if (list.status === 'revoked') return <TurnedOff cafeName={cafeName} />;

  /** The same pad for both, so a wrong PIN and a block are the same person's in both places. */
  const pinOf = (member: CounterStaffMember) => ({
    source,
    cafeName,
    member,
    blockedUntil: blocks[member.id] ?? null,
    onBlocked: (until: number) => setBlocks((now) => ({ ...now, [member.id]: until })),
    onActivity: poke,
    onBack: back,
    onRevoked: () => setList({ status: 'revoked' }),
    onRefused: (why: 'notStaff' | 'notOwner') => {
      ask();
      setNotice(why);
    },
  });

  if (step.name === 'turnOff') {
    const owners = list.status === 'ready' ? list.staff.filter((s) => s.role === 'owner') : [];
    const owner = step.member ?? (owners.length === 1 ? owners[0] : undefined);
    if (!owner) {
      return (
        <TurnOffOwners
          cafeName={cafeName}
          list={list}
          owners={owners}
          onActivity={poke}
          onKeep={toList}
          onPick={(member) => open({ name: 'turnOff', member })}
          onRetry={askAgain}
        />
      );
    }
    return (
      <PinStep
        key={`off ${owner.id}`}
        {...pinOf(owner)}
        turnsOff
        check={async (pin) => {
          const result = await turnOffCounter(source, config.secret, owner.id, pin);
          // Only now, with the server's word for it, does the phone forget. If it cannot, it says
          // that it is no longer the counter, and tries again from there.
          if (result.status === 'ok') {
            await leave('/explore').catch(() => setList({ status: 'revoked' }));
          }
          return result;
        }}
      />
    );
  }
  if (step.name === 'pin') {
    const { member } = step;
    return (
      <PinStep
        key={member.id}
        {...pinOf(member)}
        tryPin={step.tryPin}
        check={async (pin) => {
          const result = await unlockCounter(source, config.secret, member, pin);
          if (result.status === 'ok') openShift(result.shift);
          return result;
        }}
      />
    );
  }
  return (
    <NameList
      cafeId={config.cafeId}
      cafeName={cafeName}
      list={list}
      notice={shifts.notice}
      onActivity={poke}
      onPick={(member) => open({ name: 'pin', member })}
      onRetry={ask}
      onTurnOff={() => open({ name: 'turnOff' })}
    />
  );
}
