// A barista's shift on the counter phone (canvas 12 to 15, 21 to 24): scan a code, add the
// punches or redeem the reward, undo, and add a customer by number. The server decides and writes
// everything (the M3 and M4 counter functions); this only moves between screens.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { AccessibilityInfo } from 'react-native';

import { communitiesData } from '../../data/useCommunities';
import { codeForm } from '../../lib/codeForm';
import type { Shift } from '../../lib/counter';
import type { ShiftNotice } from '../../lib/counterShift';
import type { CounterSource } from '../../lib/counterSource';
import { PUSHES_WORK } from '../../lib/firstVersion';
import { haptics } from '../../lib/haptics';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { pkMobileError } from '../../lib/phone';
import { PHONE_CODES } from '../../lib/phoneCodes';
import type { StaffPreview } from '../../lib/preview';
import { answeredNotice, type EventRequest as Request } from '../../lib/staffEvents';
import {
  addFailed,
  connectionProblem,
  digitsCopy,
  digitsWrong,
  firstTryCounted,
  inviteFailed,
  lastVisitFrom,
  punchesBefore,
  punchesFor,
  recordedProblem,
  redeemFailed,
  redeemProblem,
  samePerson,
  scanProblem,
  settle,
  stillOpen,
  ticketHere,
  tooManyDrinks,
  unansweredNotice,
  undoFailed,
  undoneAdd,
  undoneNotice,
  undoRefusalCopy,
  unsureProblem,
  type DigitsSaid,
  type Doing,
  type LastVisit,
  type Problem,
  type Settled,
  type Unanswered,
} from '../../lib/staffCopy';
import {
  addCustomer,
  mayHaveHappened,
  recordVisit,
  redeemReward,
  scanDigits,
  scanPass,
  undoVisit,
  type Added,
  type CardReward,
  type CardState,
  type Recorded,
  type ScanOk,
} from '../../lib/staffVisits';
import { useCounterBack } from '../counter/useCounterBack';
import { AddCustomer, type AddCustomerOutcome } from './AddCustomer';
import { CustomerAdded, type CustomerAddedProps } from './CustomerAdded';
import { EventRequest, type AnswerOutcome, type EventAnswer } from './EventRequest';
import { PunchesAdded, type UndoOutcome } from './PunchesAdded';
import { Scanner, type ScannerNotice } from './Scanner';
import { RewardDigits } from './RewardDigits';
import { ScanResult, type AddOutcome, type RedeemOutcome } from './ScanResult';
import { Checking, ScanProblem } from './ShiftScreens';
import { SimulatedScan } from './SimulatedScan';

type View =
  | { name: 'scanner'; notice?: ScannerNotice }
  | { name: 'simulate' }
  | { name: 'checking' }
  | {
      name: 'result';
      payload: string;
      scan: ScanOk;
      /** What became of an earlier try for this person that got no answer. */
      earlier?: Settled | null;
      said?: AddOutcome | RedeemOutcome;
    }
  | { name: 'request'; request: Request; declining?: boolean }
  /** The digits of a reward, read out by the customer. */
  | { name: 'digits'; typed?: string }
  | { name: 'problem'; problem: Problem; retry?: () => void; typed?: boolean }
  | {
      name: 'added';
      visit: LastVisit;
      repeat?: boolean;
      note?: string;
      confirm?: boolean;
      undo?: UndoOutcome;
    }
  | { name: 'addCustomer'; phone?: string; error?: string }
  | { name: 'customer'; result: CustomerAddedProps['result'] };

/** Where the flow opens: on the scanner, or where a board of the preview page puts it. */
function firstView(
  { scan, last, show, add, send, request, typing, digits, then }: StaffPreview,
  unanswered: readonly Unanswered[],
): View {
  if (scan || send || request || show === 'undo' || (digits && then)) return { name: 'checking' };
  if (typing || digits) return { name: 'digits', typed: digits };
  if (last && show) return { name: 'added', visit: last, confirm: show === 'confirm' };
  if (add && PHONE_CODES) return { name: 'addCustomer', phone: add, error: pkMobileError(add) };
  return { name: 'scanner', notice: noAnswer(unanswered) };
}

const noAnswer = (tries: readonly Unanswered[]): ScannerNotice | undefined =>
  tries.length > 0 ? { text: unansweredNotice(tries), tone: 'caution' } : undefined;

/** The person of a scan and what was on their card then, to tell later what became of a try. */
const whose = ({ customerName, memberSince, card, lastVisit }: ScanOk) => ({
  customerName,
  memberSince,
  card,
  lastVisit,
});

export type ShiftFlowProps = {
  source: CounterSource;
  shift: Shift;
  /** The café, where this phone knows it by id. The server goes by the shift instead. */
  cafeId?: string;
  cafeName: string;
  /** The café's short name, for its card: "Grove card". */
  cardName?: string;
  /** The last visit this phone recorded. Kept above the shift, so a new shift can undo it. */
  lastVisit: LastVisit | null;
  onLastVisit: Dispatch<SetStateAction<LastVisit | null>>;
  /** The tries that got no answer, one for each customer, kept above the shift as well. */
  unanswered: readonly Unanswered[];
  onUnanswered: (tries: readonly Unanswered[]) => void;
  onActivity: () => void;
  onEndShift: () => void;
  /** The server says the shift is over (CF003), and what that means for what was tapped. */
  onShiftGone: (why: ShiftNotice) => void;
  /** Where a board of the preview page opens it. Empty in production. */
  start: StaffPreview;
  onStarted: () => void;
};

export function ShiftFlow({
  source,
  shift,
  cafeId,
  cafeName,
  cardName,
  lastVisit,
  onLastVisit,
  unanswered,
  onUnanswered,
  onActivity,
  onEndShift,
  onShiftGone,
  start,
  onStarted,
}: ShiftFlowProps) {
  const [opening] = useState(start);
  const [view, setView] = useState<View>(() =>
    firstView(opening, stillOpen(unanswered, source.now())),
  );
  const moves = useReduceMotion() === false;
  // Bumped whenever the barista moves on, so a late answer cannot pull them back.
  const turn = useRef(0);
  // False once the shift screen is gone: a late answer must not touch a later shift.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // The torch stays as the barista left it, from one customer to the next.
  const [torch, setTorch] = useState(false);

  // Read by the next tap, which can come before the shift has drawn again.
  const tried = useRef(unanswered);
  type Holder = Parameters<typeof samePerson>[0];
  const triedFor = (who: Holder) => tried.current.find((one) => samePerson(one, who));
  /** What is known of a customer's try now: that it got no answer, or nothing any more. */
  const setTried = (who: Holder, next: Unanswered | null) => {
    const others = tried.current.filter((one) => !samePerson(one, who));
    tried.current = next ? [...others, next] : others;
    onUnanswered(tried.current);
  };
  useEffect(() => {
    tried.current = unanswered;
  }, [unanswered]);
  /** The code that typed digits led to: the barista has none to scan again. */
  const typed = useRef<string | null>(null);
  /** The visit whose undo got no answer. */
  const undoTried = useRef<string | null>(null);

  /** The card by the name it goes by at this café: "Grove card". */
  const named = (card: CardState): CardState =>
    cardName ? { ...card, brandName: cardName } : card;

  const toScanner = useCallback((notice?: ScannerNotice) => {
    turn.current += 1;
    setView({ name: 'scanner', notice });
  }, []);

  const moved = (at: number) => !open.current || turn.current !== at;

  // Event requests waiting at this café, for an owner on shift (17.1). A barista sees none.
  const owner = shift.role === 'owner';
  const [requests, setRequests] = useState<Request[]>([]);
  const onScanner = view.name === 'scanner';
  useEffect(() => {
    if (!owner || !onScanner) return;
    let active = true;
    void communitiesData()
      .requests(cafeId ?? '', shift.token)
      .then((list) => {
        if (active) setRequests((list ?? []).filter((r) => r.answered === null));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [owner, onScanner, cafeId, shift.token]);

  /** Opens one request, as it stands now. */
  async function openRequest(eventId: string, declining = false) {
    onActivity();
    turn.current += 1;
    const at = turn.current;
    setView({ name: 'checking' });
    const request = await communitiesData()
      .request(eventId, shift.token)
      .catch(() => null);
    if (moved(at)) return;
    if (request) setView({ name: 'request', request, declining });
    else toScanner();
  }

  /** Answers it as the owner on shift. Back on the scanner, unless the screen has more to say. */
  async function answer(request: Request, given: EventAnswer): Promise<AnswerOutcome | undefined> {
    const at = turn.current;
    const result = await communitiesData()
      .answerEvent(request.eventId, given, shift.staffId, shift.token)
      .catch(() => ({ ok: false as const, reason: 'network' }));
    if (moved(at)) return undefined;
    if (result.ok && !result.already) {
      haptics.success();
      toScanner({
        text: answeredNotice(given.accept, request.community.name, PUSHES_WORK),
        tone: 'text',
      });
      return undefined;
    }
    haptics.warning();
    if (result.ok && result.already) {
      // The first answer counts: say whose it was.
      const now = await communitiesData()
        .request(request.eventId, shift.token)
        .catch(() => null);
      return {
        already: now?.answered ?? { ...result.already, accepted: now !== null },
      };
    }
    const reason = result.ok ? '' : result.reason;
    if (reason === 'shift_ended') {
      onShiftGone('ended');
      return undefined;
    }
    return {
      message:
        reason === 'lapsed'
          ? 'This request lapsed: 48 hours went by, or the event was about to start. No answer means no.'
          : reason === 'not_owner'
            ? 'Only an owner of this café can answer event requests.'
            : reason === 'taken_back'
              ? 'The organisers took this request back.'
              : reason === 'words'
                ? WORDS_REFUSED
                : 'Could not send the answer. Check the connection and try again.',
    };
  }

  // Android Back from any screen but the scanner goes back to the scanner.
  useCounterBack(
    view.name === 'scanner'
      ? null
      : () => (view.name === 'result' ? leave(view.payload) : toScanner()),
  );

  /** Off the scan result. A try of it that got no answer is not forgotten. */
  function leave(payload: string) {
    const open = stillOpen(tried.current, source.now());
    toScanner(open.some((one) => one.payload === payload) ? noAnswer(open) : undefined);
  }

  /** The shift ended before what was tapped for this code. The scanner names older tries by itself. */
  const shiftGone = (payload?: string) =>
    onShiftGone(
      tried.current.some((one) => one.payload === payload) ? 'endedUnsure' : 'endedFirst',
    );

  /** A code or a visit the server refused: why, with the warning haptic. */
  function refuse(problem: Problem, retry?: () => void) {
    haptics.warning();
    setView({ name: 'problem', problem, retry });
  }

  /** The same for a code that was good when it was scanned or typed. */
  function refuseLater(result: Parameters<typeof scanProblem>[0], doing: Doing, payload: string) {
    const again =
      typed.current === payload && result.status === 'invalid_pass' && result.reason === 'code';
    haptics.warning();
    setView({ name: 'problem', problem: scanProblem(result, doing, again), typed: again });
  }

  /** Shows a visit the server has. */
  function added(at: number, who: Holder, result: Recorded, by: string | null, note?: string) {
    const before = triedFor(who);
    const visit = lastVisitFrom(
      { ...result, card: named(result.card) },
      by,
      lastVisit,
      source.now(),
    );
    // Kept even if the barista has moved on: it happened, and it can be undone.
    onLastVisit(visit);
    if (before) setTried(who, null);
    if (moved(at)) return;
    haptics.success();
    // The drinks went on after a Redeem with no answer: their card now says what became of it.
    const redeemed =
      before?.what === 'redeem'
        ? settle(before, { ...before, card: result.card }, source.now())
        : null;
    setView({ name: 'added', visit, repeat: result.repeat, note: note ?? redeemed?.text });
  }

  /** Asks who a code is, and shows them, or why nothing can be added. */
  async function look(
    payload: string,
    opened?: ScanOk,
  ): Promise<{ scan: ScanOk; earlier: Settled | null } | undefined> {
    onActivity();
    if (codeForm(payload) === 'ticket') {
      // Nothing is sent, and the camera goes on reading.
      haptics.warning();
      AccessibilityInfo.announceForAccessibility(ticketHere);
      toScanner({ text: ticketHere, tone: 'caution', now: true });
      return undefined;
    }
    turn.current += 1;
    const at = turn.current;
    const retry = () => {
      void onScanned(payload);
    };
    setView({ name: 'checking' });
    // Digits have the answer of a scan already.
    const scan = opened ?? (await scanPass(source, shift.token, payload));
    if (moved(at)) return undefined;

    if (scan.status === 'error') {
      if (scan.kind === 'shiftEnded') shiftGone(payload);
      else refuse(connectionProblem(scan.kind), retry);
      return undefined;
    }
    if (scan.status !== 'ok') {
      refuse(scanProblem(scan));
      return undefined;
    }
    if (scan.alreadyRecorded) {
      // Recording a code that is already recorded writes nothing and returns the first result.
      const who = { ...scan, payload };
      const mine = triedFor(who)?.payload === payload;
      const first = await recordVisit(source, shift.token, payload, 1);
      if (first.status === 'recorded') added(at, who, first, mine ? shift.displayName : null);
      else if (moved(at)) return undefined;
      else if (first.status === 'error') {
        if (first.kind === 'shiftEnded') shiftGone(payload);
        else refuse(recordedProblem(first.kind), first.kind === 'network' ? retry : undefined);
      } else if (first.status === 'code_used' || first.status === 'undone') {
        refuse(scanProblem(first));
      } else refuse(recordedProblem(first.status));
      return undefined;
    }
    if (scan.isStaffHere) {
      refuse(scanProblem({ status: 'staff_here' }, opened ? 'redeem' : 'scan'));
      return undefined;
    }
    haptics.success();
    const card = named(scan.card);
    const before = triedFor({ ...scan, payload });
    const earlier = before ? settle(before, { ...scan, payload }, source.now()) : null;
    if (before && earlier && !earlier.yet) setTried(before, { ...before, told: true });
    return { scan: { ...scan, card }, earlier };
  }

  async function onScanned(payload: string) {
    const found = await look(payload);
    if (found) setView({ name: 'result', payload, ...found });
  }

  /** Digits that were typed: whose reward they open, or what to say under them. */
  async function openDigits(
    digits: string,
  ): Promise<{ line: DigitsSaid } | Extract<View, { name: 'result' }> | undefined> {
    onActivity();
    const at = turn.current;
    const result = await scanDigits(source, shift.token, digits);
    if (moved(at)) return undefined;
    if (result.status === 'ok') {
      const { payload, ...scan } = result;
      typed.current = payload;
      const found = await look(payload, scan);
      return found && { name: 'result', payload, ...found };
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      shiftGone();
      return undefined;
    }
    if (result.status !== 'error' && result.status !== 'wait' && result.status !== 'wrong_digits') {
      refuse(scanProblem(result, 'redeem'));
      return undefined;
    }
    haptics.warning();
    return {
      line:
        result.status === 'wrong_digits'
          ? digitsWrong(stillOpen(tried.current, source.now()))
          : result.status === 'wait'
            ? { tone: 'caution', text: '', waits: result.seconds }
            : result.kind === 'network'
              ? digitsCopy.network
              : digitsCopy.other,
    };
  }

  /** Records the visit. Returns only what the barista still has to do on the same screen. */
  async function add(
    scan: ScanOk,
    payload: string,
    drinks: number,
  ): Promise<AddOutcome | undefined> {
    const at = turn.current;
    const who = { ...scan, payload };
    const punches = punchesFor(drinks, scan.event);
    const now = triedFor(who);
    const first = now?.what === 'add' && now.payload === payload ? now : null;
    const result = await recordVisit(source, shift.token, payload, drinks);
    if (result.status === 'recorded') {
      // A second try whose first had gone through is an ordinary add, unless the number changed.
      const had = result.punchesAdded - (result.event?.bonusPunches ?? 0);
      const note =
        first && result.repeat && had !== drinks
          ? firstTryCounted(result.punchesAdded, punches)
          : undefined;
      added(at, who, { ...result, repeat: result.repeat && !first }, shift.displayName, note);
      return undefined;
    }
    if (result.status === 'error') {
      if (mayHaveHappened(result) && !first) {
        setTried(who, { ...whose(scan), payload, at: source.now(), what: 'add', drinks, punches });
      }
      if (moved(at)) return undefined;
      if (result.kind === 'shiftEnded') {
        shiftGone(payload);
        return undefined;
      }
      haptics.warning();
      return { message: addFailed(result.kind) };
    }
    const unsure = first !== null && result.status === 'invalid_pass';
    // Any other answer settles the first try: it added nothing.
    if (first && !unsure) setTried(who, null);
    if (moved(at)) return undefined;
    if (result.status === 'too_many_drinks') {
      haptics.warning();
      return { message: tooManyDrinks(result.maxDrinks), maxDrinks: result.maxDrinks };
    }
    if (first && result.status === 'invalid_pass') refuse(unsureProblem(first, result.reason));
    else refuseLater(result, 'add', payload);
    return undefined;
  }

  async function redeem(
    scan: ScanOk,
    payload: string,
    reward: CardReward,
  ): Promise<RedeemOutcome | undefined> {
    const at = turn.current;
    const who = { ...scan, payload };
    const now = triedFor(who);
    const first =
      now?.what === 'redeem' && now.payload === payload && now.reward.id === reward.id ? now : null;
    const result = await redeemReward(source, shift.token, payload, reward.id);
    if (result.status === 'error' && mayHaveHappened(result) && !first) {
      setTried(who, { ...whose(scan), payload, at: source.now(), what: 'redeem', reward });
    }
    const unsure = first !== null && result.status === 'invalid_pass';
    if (first && result.status !== 'error' && !unsure) setTried(who, null);
    if (moved(at)) return undefined;
    if (result.status === 'redeemed') {
      haptics.success();
      return { redeemed: named(result.card) };
    }
    if (result.status === 'already_redeemed' && first && result.cafeName === cafeName) {
      // The first try went through and only its answer was lost.
      haptics.success();
      return { redeemed: null };
    }
    if (result.status === 'invalid_pass') {
      if (first) refuse(unsureProblem(first, result.reason));
      else refuseLater(result, 'redeem', payload);
      return undefined;
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      shiftGone(payload);
      return undefined;
    }
    haptics.warning();
    return result.status === 'error'
      ? { message: redeemFailed(result.kind) }
      : { refused: redeemProblem(result, new Date(source.now())) };
  }

  async function sendInvite(
    phone: string,
    drinks: number,
    requestId: string,
  ): Promise<AddCustomerOutcome | undefined> {
    const at = turn.current;
    // A visit like any other: kept even if the barista has moved on, and it can be undone.
    const keep = ({ visit }: Added) =>
      onLastVisit(lastVisitFrom(visit, shift.displayName, lastVisit, source.now()));
    const result = await addCustomer(
      source,
      { shift_token: shift.token, phone, drinks, request_id: requestId },
      (late) => {
        if (late.status === 'added') keep(late);
      },
    );
    if (result.status === 'added') {
      keep(result);
      if (!moved(at)) {
        haptics.success();
        setView({ name: 'customer', result });
      }
      return undefined;
    }
    if (moved(at)) return undefined;
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone('endedFirst');
      return undefined;
    }
    haptics.warning();
    switch (result.status) {
      case 'invalid_phone':
        return { field: pkMobileError('')! };
      case 'too_many_drinks':
        return { message: tooManyDrinks(result.maxDrinks), maxDrinks: result.maxDrinks };
      case 'undone':
        return { message: undoneAdd };
      case 'error':
        return { message: inviteFailed(result.kind), unanswered: true };
      default:
        setView({ name: 'customer', result: { status: result.status } });
        return undefined;
    }
  }

  async function undo(visit: LastVisit): Promise<UndoOutcome | undefined> {
    const { visitId, customerName } = visit;
    const at = turn.current;
    const again = undoTried.current === visitId;
    const result = await undoVisit(source, shift.token, visitId);
    if (result.status === 'error') {
      if (mayHaveHappened(result)) undoTried.current = visitId;
    } else {
      // Undone, or never to be undone: either way this phone stops offering it.
      onLastVisit((current) => (current?.visitId === visitId ? null : current));
    }
    if (moved(at)) return undefined;
    if (result.status === 'undone') {
      const { card, shared } = result;
      toScanner({
        text: undoneNotice(customerName, card.punches, card.slots, shared),
        tone: 'pink',
      });
      return undefined;
    }
    if (result.status === 'already_undone' && again) {
      // The first try went through and only its answer was lost.
      const slots = visit.slotsBefore ?? visit.slots;
      toScanner({ text: undoneNotice(customerName, punchesBefore(visit), slots), tone: 'pink' });
      return undefined;
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone('endedFirst');
      return undefined;
    }
    haptics.warning();
    return result.status === 'error'
      ? { message: undoFailed(result.kind), final: false, unsure: mayHaveHappened(result) }
      : { message: undoRefusalCopy[result.status], final: true };
  }

  /** A board of the preview page goes the way a barista would: the same calls, no faked answer. */
  async function play({
    scan,
    then,
    again,
    leave: leaves,
    next,
    drinks = 1,
    last,
    show,
    add: phone,
    send,
    request,
    declining,
    digits,
  }: StaffPreview) {
    if (last) onLastVisit(last);
    if (request) {
      await openRequest(request, declining);
    } else if (last && show === 'undo') {
      const refused = await undo(last);
      if (refused) setView({ name: 'added', visit: last, undo: refused });
    } else if (phone && send) {
      await sendInvite(phone, drinks, send);
    } else if (digits && then) {
      const found = await openDigits(digits);
      if (found && 'scan' in found) {
        await redeem(found.scan, found.payload, found.scan.card.rewards[0]!);
      }
    } else if (scan) {
      const found = await look(scan);
      if (!found) return;
      const [reward] = found.scan.card.rewards;
      const tap = (count: number) =>
        then === 'add'
          ? add(found.scan, scan, count)
          : then === 'redeem' && reward
            ? redeem(found.scan, scan, reward)
            : undefined;
      let said = await tap(drinks);
      if (said && again) said = await tap(again);
      if (said && next) await onScanned(next);
      else if (said && leaves) leave(scan);
      else if (said || !then) setView({ name: 'result', payload: scan, ...found, said });
    }
  }
  const playing = useRef(play);
  useEffect(() => {
    playing.current = play;
  });
  useEffect(() => {
    const timer = setTimeout(() => void playing.current(opening), 0);
    onStarted();
    return () => clearTimeout(timer);
  }, [opening, onStarted]);

  const screen = { cafeName, cardName, onActivity, moves };

  switch (view.name) {
    case 'simulate':
      return (
        <SimulatedScan
          {...screen}
          codes={source.simulatedCodes ?? (() => [])}
          onScanned={onScanned}
          onClose={() => toScanner()}
        />
      );
    case 'digits':
      return (
        <RewardDigits
          cafeName={cafeName}
          now={source.now}
          onActivity={onActivity}
          tryDigits={view.typed}
          onTyped={async (digits) => {
            const found = await openDigits(digits);
            if (!found) return undefined;
            if ('line' in found) return found.line;
            setView(found);
            return undefined;
          }}
          onBack={() => toScanner()}
        />
      );
    case 'checking':
      return <Checking cafeName={cafeName} onActivity={onActivity} onClose={() => toScanner()} />;
    case 'result':
      return (
        <ScanResult
          {...screen}
          scan={view.scan}
          earlier={view.earlier}
          startDrinks={opening.scan === view.payload ? opening.drinks : undefined}
          startSaid={view.said}
          onAdd={(drinks) => add(view.scan, view.payload, drinks)}
          onRedeem={(reward) => redeem(view.scan, view.payload, reward)}
          onAddDrinks={() => void onScanned(view.payload)}
          onDone={() => leave(view.payload)}
        />
      );
    case 'request':
      return (
        <EventRequest
          {...screen}
          request={view.request}
          startDeclining={view.declining}
          onAnswer={(given) => answer(view.request, given)}
          onClose={() => toScanner()}
        />
      );
    case 'problem':
      return (
        <ScanProblem
          {...screen}
          problem={view.problem}
          onRetry={view.retry}
          onScanAgain={() => toScanner()}
          onTypeAgain={view.typed ? () => setView({ name: 'digits' }) : undefined}
        />
      );
    case 'added':
      return (
        <PunchesAdded
          {...screen}
          visit={view.visit}
          repeat={view.repeat}
          note={view.note}
          startConfirm={view.confirm}
          startOutcome={view.undo}
          onUndo={() => undo(view.visit)}
          onDone={() => toScanner()}
        />
      );
    case 'addCustomer':
      return (
        <AddCustomer
          {...screen}
          start={view.phone ? { phone: view.phone, error: view.error } : undefined}
          onSend={sendInvite}
          onClose={() => toScanner()}
        />
      );
    case 'customer':
      return <CustomerAdded {...screen} result={view.result} onDone={() => toScanner()} />;
    default:
      return (
        <Scanner
          {...screen}
          displayName={shift.displayName}
          lastVisit={lastVisit}
          notice={view.notice}
          cameraOff={opening.cameraOff}
          torch={torch}
          onTorch={setTorch}
          onScanned={onScanned}
          onAddCustomer={() => setView({ name: 'addCustomer' })}
          onEndShift={onEndShift}
          onTypeDigits={() => setView({ name: 'digits' })}
          onOpenUndo={() => {
            if (lastVisit) setView({ name: 'added', visit: lastVisit });
          }}
          onSimulate={source.simulatedCodes ? () => setView({ name: 'simulate' }) : undefined}
          requests={requests.map((r) => ({
            eventId: r.eventId,
            communityName: r.community.name,
          }))}
          onOpenRequest={owner ? (eventId) => void openRequest(eventId) : undefined}
        />
      );
  }
}
