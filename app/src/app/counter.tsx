// Counter mode (D44): the café's shared counter phone. No tab bar; the burgundy staff band shows
// "Staff mode" and the café name. A barista taps their name and enters their PIN, which opens a
// shift (components/staff); End shift, 10 minutes without a touch or 12 hours lock the phone back
// to the name list. The screens are in components/counter (canvas 19a to 20b).
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { NameList, type StaffList } from '../components/counter/NameList';
import { PinStep } from '../components/counter/PinStep';
import { TurnedOff, TurnOffConfirm, TurnOffSignIn } from '../components/counter/TurnOff';
import { useCounterBack } from '../components/counter/useCounterBack';
import { ShiftFlow } from '../components/staff/ShiftFlow';
import { useAuth } from '../lib/auth';
import { fetchCounterStaff, type CounterConfig, type CounterStaffMember } from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import type { CounterShift } from '../lib/counterShift';
import type { CounterSource } from '../lib/counterSource';
import { previewCounter, previewStaff, type CounterPreview } from '../lib/preview';
import { useIdleLock } from '../lib/useIdleLock';

export default function CounterScreen() {
  const { mode, config, source, shifts, turningOff } = useCounter();
  const { status } = useAuth();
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
  if (mode === 'ended') return <TurnedOff here cafeName={config.cafeName} />;
  // The counter gate moves the app off this screen when the phone is not a counter.
  if (mode !== 'on' || !source) return null;
  // Someone signed in on the counter phone: only an owner turning counter mode off does that.
  if (status === 'signedIn' || turningOff) {
    return <TurnOffConfirm source={source} config={config} />;
  }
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
        onActivity={shifts.poke}
        onEndShift={() => shifts.endShift('ended')}
        onShiftGone={() => shifts.endShift('ended')}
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
  | { name: 'turnOff' };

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
  const { renameCafe } = useCounter();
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

  /** The name list, fetched again so staff changes show. */
  const ask = useCallback(() => {
    setStep({ name: 'list' });
    setList({ status: 'loading' });
    setAsked((n) => n + 1);
  }, []);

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
  useCounterBack(step.name === 'pin' ? toList : null);

  const { cafeName } = config;
  if (list.status === 'revoked') return <TurnedOff cafeName={cafeName} />;
  if (step.name === 'turnOff') {
    return <TurnOffSignIn cafeName={cafeName} onActivity={poke} onKeep={toList} />;
  }
  if (step.name === 'pin') {
    const { member } = step;
    return (
      <PinStep
        source={source}
        config={config}
        member={member}
        tryPin={step.tryPin}
        blockedUntil={blocks[member.id] ?? null}
        onBlocked={(until) => setBlocks((now) => ({ ...now, [member.id]: until }))}
        onActivity={poke}
        onBack={toList}
        onUnlocked={openShift}
        onRevoked={() => setList({ status: 'revoked' })}
        onNotStaff={() => {
          ask();
          setNotice('notStaff');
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
