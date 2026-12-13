// A barista's shift on the counter phone: scan, the result, add the punches, and undo. The server
// decides and writes everything (the M3 counter functions); this only moves between screens.
// Reward redemption and adding a customer by number come in M4 step 2.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { BackHandler } from 'react-native';

import { useAuth } from '../../lib/auth';
import { counterCopy, type Shift } from '../../lib/counter';
import {
  addFailed,
  connectionProblem,
  lastVisitFrom,
  scanProblem,
  tooManyDrinks,
  undoneNotice,
  undoRefusalCopy,
  type LastVisit,
  type Problem,
} from '../../lib/staffCopy';
import {
  recordVisit,
  scanPass,
  undoVisit,
  type Recorded,
  type RecordResult,
  type ScanOk,
} from '../../lib/staffVisits';
import { PunchesAdded, type UndoOutcome } from './PunchesAdded';
import { Scanner } from './Scanner';
import { ScanResult, type AddOutcome } from './ScanResult';
import { Checking, ScanProblem, ShiftSettings } from './ShiftScreens';

type View =
  | { name: 'scanner'; notice?: string }
  | { name: 'settings' }
  | { name: 'checking' }
  | { name: 'result'; payload: string; scan: ScanOk }
  | { name: 'problem'; problem: Problem; retry?: () => void }
  | { name: 'added'; visit: LastVisit; repeat: boolean };

export type ShiftFlowProps = {
  shift: Shift;
  cafeName: string;
  /** The last visit this phone recorded. Kept above the shift, so a new shift can undo it. */
  lastVisit: LastVisit | null;
  onLastVisit: Dispatch<SetStateAction<LastVisit | null>>;
  onActivity: () => void;
  onEndShift: () => void;
  /** The server says the shift is over (CF003). */
  onShiftGone: () => void;
};

export function ShiftFlow({
  shift,
  cafeName,
  lastVisit,
  onLastVisit,
  onActivity,
  onEndShift,
  onShiftGone,
}: ShiftFlowProps) {
  const { client } = useAuth();
  const [view, setView] = useState<View>({ name: 'scanner' });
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

  const toScanner = useCallback((notice?: string) => {
    turn.current += 1;
    setView({ name: 'scanner', notice });
  }, []);

  const moved = (at: number) => !open.current || turn.current !== at;

  // Android Back from any screen but the scanner goes back to the scanner.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view.name === 'scanner') return false;
      toScanner();
      return true;
    });
    return () => subscription.remove();
  }, [view.name, toScanner]);

  /**
   * Records the visit and shows it. Returns only what the caller still has to say: a refusal or
   * a failed call.
   */
  async function record(
    payload: string,
    drinks: number,
  ): Promise<Exclude<RecordResult, Recorded> | null> {
    if (!client) return { status: 'error', kind: 'other' };
    const at = turn.current;
    const result = await recordVisit(client, shift.token, payload, drinks);
    if (result.status === 'recorded') {
      const visit = lastVisitFrom(result, shift.displayName, lastVisit);
      // Kept even if the barista has moved on: it happened, and it can be undone.
      onLastVisit(visit);
      if (!moved(at)) setView({ name: 'added', visit, repeat: result.repeat });
      return null;
    }
    if (moved(at)) return null;
    if (result.status === 'error' && result.kind === 'shiftEnded') {
      onShiftGone();
      return null;
    }
    return result;
  }

  async function onScanned(payload: string) {
    if (!client) return setView({ name: 'problem', problem: connectionProblem('other') });
    onActivity();
    turn.current += 1;
    const at = turn.current;
    const retry = () => {
      onScanned(payload);
    };
    setView({ name: 'checking' });
    const scan = await scanPass(client, shift.token, payload);
    if (moved(at)) return;

    if (scan.status === 'error') {
      if (scan.kind === 'shiftEnded') return onShiftGone();
      return setView({ name: 'problem', problem: connectionProblem(scan.kind), retry });
    }
    if (scan.status !== 'ok') return setView({ name: 'problem', problem: scanProblem(scan) });

    if (scan.alreadyRecorded) {
      // Recording a code that is already recorded writes nothing and returns the first result.
      const refused = await record(payload, 1);
      if (!refused) return;
      if (refused.status === 'error') {
        return setView({ name: 'problem', problem: connectionProblem(refused.kind), retry });
      }
      if (refused.status === 'too_many_drinks') {
        return setView({ name: 'problem', problem: connectionProblem('other'), retry });
      }
      return setView({ name: 'problem', problem: scanProblem(refused) });
    }
    if (scan.isStaffHere) {
      return setView({ name: 'problem', problem: scanProblem({ status: 'staff_here' }) });
    }
    setView({ name: 'result', payload, scan });
  }

  async function add(payload: string, drinks: number): Promise<AddOutcome | undefined> {
    const refused = await record(payload, drinks);
    if (!refused) return undefined;
    if (refused.status === 'error') return { message: addFailed(refused.kind) };
    if (refused.status === 'too_many_drinks') {
      return { message: tooManyDrinks(refused.maxDrinks), maxDrinks: refused.maxDrinks };
    }
    setView({ name: 'problem', problem: scanProblem(refused) });
    return undefined;
  }

  async function undo(visit: LastVisit): Promise<UndoOutcome | undefined> {
    if (!client) return { message: counterCopy.other, final: false };
    const at = turn.current;
    const result = await undoVisit(client, shift.token, visit.visitId);
    // Undone, or never to be undone: either way this phone stops offering it.
    if (result.status !== 'error') {
      onLastVisit((current) => (current?.visitId === visit.visitId ? null : current));
    }
    if (moved(at)) return undefined;
    if (result.status === 'undone') {
      toScanner(undoneNotice(visit.customerName, result.card.punches, result.card.slots));
      return undefined;
    }
    if (result.status === 'error') {
      if (result.kind === 'shiftEnded') {
        onShiftGone();
        return undefined;
      }
      return {
        message: result.kind === 'network' ? counterCopy.network : counterCopy.other,
        final: false,
      };
    }
    return { message: undoRefusalCopy[result.status], final: true };
  }

  const frame = { cafeName, onActivity };

  switch (view.name) {
    case 'settings':
      return (
        <ShiftSettings
          {...frame}
          displayName={shift.displayName}
          onEndShift={onEndShift}
          onClose={() => toScanner()}
        />
      );
    case 'checking':
      return <Checking {...frame} onClose={() => toScanner()} />;
    case 'result':
      return (
        <ScanResult
          {...frame}
          scan={view.scan}
          onAdd={(drinks) => add(view.payload, drinks)}
          onCancel={() => toScanner()}
        />
      );
    case 'problem':
      return (
        <ScanProblem
          {...frame}
          problem={view.problem}
          onRetry={view.retry}
          onScanAgain={() => toScanner()}
        />
      );
    case 'added':
      return (
        <PunchesAdded
          {...frame}
          visit={view.visit}
          repeat={view.repeat}
          onUndo={() => undo(view.visit)}
          onDone={() => toScanner()}
        />
      );
    default:
      return (
        <Scanner
          {...frame}
          lastVisit={lastVisit}
          notice={view.notice}
          onScanned={onScanned}
          onOpenSettings={() => setView({ name: 'settings' })}
          onOpenUndo={() => {
            if (lastVisit) setView({ name: 'added', visit: lastVisit, repeat: false });
          }}
        />
      );
  }
}
