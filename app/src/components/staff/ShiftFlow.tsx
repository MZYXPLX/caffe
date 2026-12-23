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

import { communitiesData } from '../../data/useCommunities';
import { counterCopy, type Shift } from '../../lib/counter';
import type { CounterSource } from '../../lib/counterSource';
import { PUSHES_WORK } from '../../lib/firstVersion';
import { haptics } from '../../lib/haptics';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { pkMobileError } from '../../lib/phone';
import { PHONE_CODES } from '../../lib/phoneCodes';
import type { StaffPreview } from '../../lib/preview';
import {
  answeredNotice,
  checkedInNotice,
  type EventRequest as Request,
} from '../../lib/staffEvents';
import {
  addFailed,
  connectionProblem,
  eventXpLine,
  inviteFailed,
  lastVisitFrom,
  redeemFailed,
  redeemProblem,
  scanProblem,
  tooManyDrinks,
  undoneAdd,
  undoneNotice,
  undoRefusalCopy,
  type LastVisit,
  type Problem,
} from '../../lib/staffCopy';
import {
  addCustomer,
  recordVisit,
  redeemReward,
  scanPass,
  undoVisit,
  type CardReward,
  type Recorded,
  type RecordResult,
  type ScanEvent,
  type ScanOk,
} from '../../lib/staffVisits';
import { useCounterBack } from '../counter/useCounterBack';
import {
  cardConnectionProblem,
  cardTooManyDrinks,
  lookAtCard,
  readCards,
  staffCardProblem,
  switchOffCard,
  switchOffFailed,
  switchOnCard,
  switchOnFailed,
  printedName,
  type CardList,
  type StaffCard,
} from '../../lib/staffCards';
import { cardCodeOf } from '../../lib/printedCard';
import { AddCustomer, type AddCustomerOutcome } from './AddCustomer';
import { CustomerAdded, type CustomerAddedProps } from './CustomerAdded';
import { EventRequest, type AnswerOutcome, type EventAnswer } from './EventRequest';
import { EventScan } from './EventScan';
import { PrintedCardOn, PrintedCards, PrintedCardSet, PrintedCardUndo } from './PrintedCards';
import { PunchesAdded, type UndoOutcome } from './PunchesAdded';
import { Scanner, type ScannerNotice } from './Scanner';
import { ScanResult, type AddOutcome, type RedeemOutcome } from './ScanResult';
import { Checking, ScanProblem } from './ShiftScreens';
import { SimulatedScan } from './SimulatedScan';

type View =
  | { name: 'scanner'; notice?: ScannerNotice }
  | { name: 'simulate' }
  | { name: 'checking' }
  | { name: 'result'; payload: string; scan: ScanOk; redeemed?: RedeemOutcome }
  | { name: 'event'; payload: string; scan: ScanOk; events: ScanEvent[] }
  | { name: 'request'; request: Request; declining?: boolean }
  | { name: 'problem'; problem: Problem; retry?: () => void }
  | { name: 'added'; visit: LastVisit; repeat?: boolean; confirm?: boolean; undo?: UndoOutcome }
  | { name: 'addCustomer'; phone?: string; error?: string }
  | { name: 'customer'; result: CustomerAddedProps['result'] }
  | { name: 'card'; code: string; card: StaffCard; maxDrinks: number }
  | { name: 'cardOn'; card: StaffCard }
  | { name: 'cards'; list: CardList }
  | { name: 'cardUndo'; card: StaffCard };

/** Where the flow opens: on the scanner, or where a board of the preview page puts it. */
function firstView({ scan, last, show, add, send, request, cards }: StaffPreview): View {
  if (scan || send || request || cards || show === 'undo') return { name: 'checking' };
  if (last && show) return { name: 'added', visit: last, confirm: show === 'confirm' };
  if (add && PHONE_CODES) return { name: 'addCustomer', phone: add, error: pkMobileError(add) };
  return { name: 'scanner' };
}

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
  onActivity: () => void;
  onEndShift: () => void;
  /** The server says the shift is over (CF003). */
  onShiftGone: () => void;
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
  onActivity,
  onEndShift,
  onShiftGone,
  start,
  onStarted,
}: ShiftFlowProps) {
  const [opening] = useState(start);
  const [view, setView] = useState<View>(() => firstView(opening));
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
      const pushes = communitiesData().whole && PUSHES_WORK;
      toScanner({
        text: answeredNotice(given.accept, request.community.name, pushes),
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
      onShiftGone();
      return undefined;
    }
    return {
      message:
        reason === 'lapsed'
          ? 'This request lapsed: 48 hours went by, or the event was about to start.'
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
  useCounterBack(view.name === 'scanner' ? null : () => toScanner());

  /** A code or a visit the server refused: why, with the warning haptic. */
  function refuse(problem: Problem, retry?: () => void) {
    haptics.warning();
    setView({ name: 'problem', problem, retry });
  }

  /**
   * Records the visit and shows it. Returns only what the caller still has to say: a refusal or
   * a failed call.
   */
  async function record(
    payload: string,
    drinks: number,
    /** The event this scan checks them in to. */
    checkIn?: ScanEvent,
    /** Named to the server, which told of it. The simulated world finds its own. */
    eventId?: string,
  ): Promise<Exclude<RecordResult, Recorded> | null> {
    const at = turn.current;
    const result = await recordVisit(source, shift.token, payload, drinks, eventId);
    if (result.status === 'recorded') {
      const visit = lastVisitFrom(
        result,
        shift.displayName,
        lastVisit,
        source.now(),
        checkIn?.community.name ?? undefined,
      );
      // Kept even if the barista has moved on: it happened, and it can be undone.
      onLastVisit(visit);
      if (!moved(at)) {
        haptics.success();
        // Checked in without a drink (17.2): straight back to the scanner, which says so.
        if (result.punchesAdded === 0 && visit.event) {
          // The XP too, when the scan could not say it beforehand.
          const xp = checkIn?.xp === null ? eventXpLine(visit.event) : undefined;
          toScanner({
            text: checkedInNotice(result.customerName, visit.event.communityName, xp),
            tone: 'text',
          });
        } else {
          setView({ name: 'added', visit, repeat: result.repeat });
        }
      }
      return null;
    }
    if (moved(at)) return null;
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
      return null;
    }
    return result;
  }

  /** Asks who a code is. Returns the customer when the barista can go on with them. */
  async function look(payload: string): Promise<ScanOk | null> {
    onActivity();
    turn.current += 1;
    const at = turn.current;
    const retry = () => {
      void onScanned(payload);
    };
    setView({ name: 'checking' });
    const scan = await scanPass(source, shift.token, payload);
    if (moved(at)) return null;

    if (scan.status === 'error') {
      if (scan.kind === 'shiftEnded') onShiftGone();
      else refuse(connectionProblem(scan.kind), retry);
      return null;
    }
    if (scan.status !== 'ok') {
      refuse(scanProblem(scan));
      return null;
    }
    if (scan.alreadyRecorded) {
      // Recording a code that is already recorded writes nothing and returns the first result.
      const refused = await record(payload, 1);
      if (!refused) return null;
      if (refused.status === 'error') refuse(connectionProblem(refused.kind), retry);
      else if (refused.status === 'too_many_drinks') refuse(connectionProblem('other'), retry);
      else refuse(scanProblem(refused, source.now()));
      return null;
    }
    if (scan.isStaffHere) {
      refuse(scanProblem({ status: 'staff_here' }));
      return null;
    }
    haptics.success();
    return scan;
  }

  /**
   * What the scan means at the events on now at the café (17.2 to 17.4), or null for an ordinary
   * scan. A full card with no check-in goes to the ordinary result, where the reward can be used.
   * The server says it with the scan; the simulated world is asked.
   */
  async function eventsFor(scan: ScanOk): Promise<ScanEvent[] | null> {
    let { events } = scan;
    if (!events && scan.customerId && cafeId) {
      const event = await communitiesData()
        .eventScan(cafeId, scan.customerId)
        .catch(() => null);
      events = event && [event];
    }
    if (!events?.length || (!events[0].checksIn && scan.card.rewards.length > 0)) return null;
    return events;
  }

  // Printed one-time cards (docs/contracts/one-time-cards.md). The same scanner reads them: what the
  // code holds says which it is, so there is no mode to choose.

  async function openCard(code: string) {
    onActivity();
    turn.current += 1;
    const at = turn.current;
    setView({ name: 'checking' });
    const found = await lookAtCard(source, shift.token, code);
    if (moved(at)) return;
    if (found.status === 'error') {
      if (found.kind === 'shiftEnded') onShiftGone();
      else refuse(cardConnectionProblem(found.kind), () => void openCard(code));
      return;
    }
    if (found.status !== 'ok') {
      refuse(staffCardProblem(found, source.now()));
      return;
    }
    const { card, maxDrinks } = found;
    if (card.state === 'used' || card.state === 'over' || card.state === 'withdrawn') {
      refuse(staffCardProblem({ status: card.state, card }, source.now()));
      return;
    }
    haptics.success();
    setView({ name: 'card', code, card, maxDrinks });
  }

  /** Needs an answer, and is never kept to send later. The same call twice is safe. */
  async function switchOn(code: string, drinks: number): Promise<AddOutcome | undefined> {
    const at = turn.current;
    const result = await switchOnCard(source, shift.token, code, drinks);
    if (moved(at)) return undefined;
    if (result.status === 'on') {
      haptics.success();
      setView({ name: 'cardOn', card: result.card });
      return undefined;
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
      return undefined;
    }
    if (result.status === 'error' || result.status === 'too_many_drinks') {
      haptics.warning();
      return result.status === 'error'
        ? { message: switchOnFailed(result.kind) }
        : { message: cardTooManyDrinks(result.maxDrinks), maxDrinks: result.maxDrinks };
    }
    refuse(staffCardProblem(result, source.now()));
    return undefined;
  }

  async function switchOff(card: StaffCard): Promise<{ message: string } | undefined> {
    const at = turn.current;
    const result = await switchOffCard(source, shift.token, card.id);
    if (moved(at)) return undefined;
    if (result.status === 'off' || result.status === 'not_on') {
      toScanner({
        text: `${printedName(card)} is off. Scan it to switch it on again today.`,
        tone: 'text',
      });
      return undefined;
    }
    if (result.status === 'error') {
      if (result.kind === 'shiftEnded') {
        onShiftGone();
        return undefined;
      }
      haptics.warning();
      return { message: switchOffFailed(result.kind) };
    }
    // A customer was faster, or its day ended.
    refuse(staffCardProblem(result, source.now()));
    return undefined;
  }

  async function openCards() {
    onActivity();
    turn.current += 1;
    const at = turn.current;
    setView({ name: 'checking' });
    const list = await readCards(source, shift.token);
    if (moved(at)) return;
    if (list.status === 'ok') setView({ name: 'cards', list });
    else if (list.kind === 'shiftEnded') onShiftGone();
    else {
      refuse(
        {
          ...cardConnectionProblem(list.kind),
          message: 'The list of printed cards did not load. Check the connection, then try again.',
        },
        () => void openCards(),
      );
    }
  }

  async function onScanned(payload: string) {
    const code = cardCodeOf(payload);
    if (code) {
      await openCard(code);
      return;
    }
    const scan = await look(payload);
    if (!scan) return;
    const at = turn.current;
    const events = await eventsFor(scan);
    if (moved(at)) return;
    setView(events ? { name: 'event', payload, scan, events } : { name: 'result', payload, scan });
  }

  async function add(
    payload: string,
    drinks: number,
    checkIn?: ScanEvent,
    eventId?: string,
  ): Promise<AddOutcome | undefined> {
    const refused = await record(payload, drinks, checkIn, eventId);
    if (!refused) return undefined;
    if (refused.status === 'error' || refused.status === 'too_many_drinks') {
      haptics.warning();
      return refused.status === 'error'
        ? { message: addFailed(refused.kind) }
        : { message: tooManyDrinks(refused.maxDrinks), maxDrinks: refused.maxDrinks };
    }
    refuse(scanProblem(refused, source.now()));
    return undefined;
  }

  async function redeem(
    payload: string,
    reward: CardReward,
    retry: boolean,
  ): Promise<RedeemOutcome | undefined> {
    const at = turn.current;
    const result = await redeemReward(source, shift.token, payload, reward.id);
    if (moved(at)) return undefined;
    if (result.status === 'redeemed') {
      haptics.success();
      return { redeemed: result.card };
    }
    if (result.status === 'already_redeemed' && retry && result.cafeName === cafeName) {
      // The first try went through and only its answer was lost.
      haptics.success();
      return { redeemed: null };
    }
    if (result.status === 'invalid_pass') {
      refuse(scanProblem(result));
      return undefined;
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
      return undefined;
    }
    haptics.warning();
    return result.status === 'error'
      ? { message: redeemFailed(result.kind) }
      : { refused: redeemProblem(result) };
  }

  async function sendInvite(
    phone: string,
    drinks: number,
    requestId: string,
  ): Promise<AddCustomerOutcome | undefined> {
    const at = turn.current;
    const result = await addCustomer(source, {
      shift_token: shift.token,
      phone,
      drinks,
      request_id: requestId,
    });
    if (result.status === 'added') {
      // A visit like any other: kept even if the barista has moved on, and it can be undone.
      onLastVisit(lastVisitFrom(result.visit, shift.displayName, lastVisit, source.now()));
      if (!moved(at)) {
        haptics.success();
        setView({ name: 'customer', result });
      }
      return undefined;
    }
    if (moved(at)) return undefined;
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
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

  const undo = (visit: LastVisit) => undoOf(visit.visitId, visit.customerName, visit);

  /** `visit` is what this phone knows of it: nothing of a printed card's. */
  async function undoOf(
    visitId: string,
    customerName: string,
    visit?: LastVisit,
  ): Promise<UndoOutcome | undefined> {
    const at = turn.current;
    const result = await undoVisit(source, shift.token, visitId);
    // Undone, or never to be undone: either way this phone stops offering it.
    if (result.status !== 'error') {
      onLastVisit((current) => (current?.visitId === visitId ? null : current));
    }
    if (moved(at)) return undefined;
    if (result.status === 'undone') {
      toScanner({
        text: undoneNotice(customerName, result.card.punches, result.card.slots, visit),
        tone: 'pink',
      });
      return undefined;
    }
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
      return undefined;
    }
    haptics.warning();
    if (result.status === 'error') {
      return {
        message: result.kind === 'network' ? counterCopy.network : counterCopy.other,
        final: false,
      };
    }
    return { message: undoRefusalCopy[result.status], final: true };
  }

  /** A board of the preview page goes the way a barista would: the same calls, no faked answer. */
  async function play({
    scan,
    then,
    drinks = 1,
    last,
    show,
    add: phone,
    send,
    request,
    declining,
    cards,
  }: StaffPreview) {
    if (last) onLastVisit(last);
    const code = cardCodeOf(scan);
    if (cards) {
      await openCards();
    } else if (code) {
      await openCard(code);
      if (then === 'add') await switchOn(code, drinks);
    } else if (request) {
      await openRequest(request, declining);
    } else if (last && show === 'undo') {
      const refused = await undo(last);
      if (refused) setView({ name: 'added', visit: last, undo: refused });
    } else if (phone && send) {
      await sendInvite(phone, drinks, send);
    } else if (scan) {
      const customer = await look(scan);
      if (!customer) return;
      const [reward] = customer.card.rewards;
      const events = then ? null : await eventsFor(customer);
      if (events) {
        setView({ name: 'event', payload: scan, scan: customer, events });
      } else if (then === 'add') {
        await add(scan, drinks);
      } else {
        const redeemed =
          then === 'redeem' && reward ? await redeem(scan, reward, false) : undefined;
        setView({ name: 'result', payload: scan, scan: customer, redeemed });
      }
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
    case 'checking':
      return <Checking cafeName={cafeName} onActivity={onActivity} onClose={() => toScanner()} />;
    case 'result':
      return (
        <ScanResult
          {...screen}
          scan={view.scan}
          startDrinks={opening.scan === view.payload ? opening.drinks : undefined}
          startRedeem={view.redeemed}
          onAdd={(drinks) => add(view.payload, drinks)}
          onRedeem={(reward, retry) => redeem(view.payload, reward, retry)}
          onAddDrinks={() => void onScanned(view.payload)}
          onDone={() => toScanner()}
        />
      );
    case 'event':
      return (
        <EventScan
          {...screen}
          scan={view.scan}
          events={view.events}
          startDrinks={opening.scan === view.payload ? opening.drinks : undefined}
          onAdd={(drinks, event) =>
            event.checksIn
              ? add(view.payload, drinks, event, view.scan.events ? event.eventId : undefined)
              : add(view.payload, drinks)
          }
          onDone={() => toScanner()}
        />
      );
    case 'request':
      return (
        <EventRequest
          {...screen}
          request={view.request}
          startDeclining={view.declining}
          brandName={cardName ?? cafeName}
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
        />
      );
    case 'added':
      return (
        <PunchesAdded
          {...screen}
          visit={view.visit}
          repeat={view.repeat}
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
    case 'card':
      return (
        <PrintedCardSet
          {...screen}
          card={view.card}
          maxDrinks={view.maxDrinks}
          startDrinks={cardCodeOf(opening.scan) === view.code ? opening.drinks : undefined}
          onSwitchOn={(drinks) => switchOn(view.code, drinks)}
          onSwitchOff={() => switchOff(view.card)}
          onDone={() => toScanner()}
        />
      );
    case 'cardOn':
      return (
        <PrintedCardOn
          {...screen}
          card={view.card}
          onSwitchOff={() => switchOff(view.card)}
          onDone={() => toScanner()}
        />
      );
    case 'cards':
      return (
        <PrintedCards
          {...screen}
          list={view.list}
          onOpenUndo={(card) => setView({ name: 'cardUndo', card })}
          onSwitchOff={switchOff}
          onDone={() => toScanner()}
        />
      );
    case 'cardUndo':
      return (
        <PrintedCardUndo
          {...screen}
          card={view.card}
          onUndo={() => undoOf(view.card.visitId!, view.card.customer ?? 'Commotion member')}
          onDone={() => toScanner()}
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
          onScanned={onScanned}
          onAddCustomer={() => setView({ name: 'addCustomer' })}
          onPrintedCards={() => void openCards()}
          onEndShift={onEndShift}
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
