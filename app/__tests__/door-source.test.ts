// The host's scanner on the phone (data/useDoor, lib/codeForm): what a code in front of the camera is, one id
// for each reading and the same one for a lost answer; and the invented world's codes in place of a camera,
// one for each answer of 11.6.
import { noticeHref, noticeLook } from '../src/components/account/notices';
import { doorData } from '../src/data/useDoor';
import { dataSource } from '../src/data';
import { resetWorld, setTimeOfDay } from '../src/data/sim';
import { MARGIN_NOTES_EVENT } from '../src/data/invented';
import { playAsCounter, playAsCustomer } from '../src/data/sim/actions';
import { hostScansTicket, simDoor } from '../src/data/sim/doorSource';
import { simulatedCodes } from '../src/data/sim/scans';
import { currentWorld } from '../src/data/sim/store';
import { codeForm, onceInFront, OUT_OF_SIGHT_MS } from '../src/lib/codeForm';
import * as connection from '../src/lib/connection';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const CARD = 'caffe1:d0000000-0000-4000-8000-000000000001:123456';

describe('what a code is', () => {
  it('is told from its form', () => {
    expect(codeForm('CT1.0A1B')).toBe('ticket');
    expect(codeForm(CARD)).toBe('punchCard');
    for (const other of [
      'https://example.com/menu',
      '',
      'ct1.0a',
      'CT1. x',
      `CT1.${'A'.repeat(200)}`,
    ]) {
      expect(codeForm(other)).toBe('other');
    }
  });

  it('is read once while the same one stays in front of the camera', () => {
    const isNew = onceInFront();
    expect([isNew('a', 0), isNew('a', 100), isNew('a', 1900), isNew('a', 3800)]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(isNew('b', 3900)).toBe(true);
    expect(isNew('a', 4000)).toBe(true);
    expect(isNew('a', 4000 + OUT_OF_SIGHT_MS)).toBe(true);
  });
});

describe('one reading', () => {
  let scan: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    scan = jest.spyOn(dataSource().door, 'scan');
    jest.spyOn(connection, 'isOnline').mockReturnValue(true);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  const read = async (payload: string, options?: { letIn?: boolean }) => {
    const answer = doorData().scan('e1', payload, options);
    await jest.advanceTimersByTimeAsync(30_000);
    return answer;
  };
  const sent = () => scan.mock.calls.map(([, reading]) => reading.tryId as string);

  it('sends no punch card, and nothing that cannot be a ticket', async () => {
    expect(await read(CARD)).toEqual({ kind: 'punchCard' });
    expect(await read('https://example.com/menu')).toEqual({ kind: 'outOfDate' });
    expect(scan).not.toHaveBeenCalled();
  });

  it('asks again with the same id after a lost or a late answer, and says the first answer', async () => {
    const answer = { kind: 'in', guest: null, payment: null, here: 3, guests: 9 };
    scan
      .mockRejectedValueOnce(new Error('lost'))
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(answer);
    expect(await read('CT1.A')).toEqual(answer);
    expect(scan).toHaveBeenCalledTimes(3);
    expect(new Set(sent()).size).toBe(1);
    expect(sent()[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('keeps the id of a reading that never got an answer for the next time, and no longer', async () => {
    scan.mockRejectedValue(new Error('lost'));
    expect(await read('CT1.B')).toEqual({ kind: 'offline' });
    scan.mockResolvedValue({ kind: 'outOfDate' });
    await read('CT1.B');
    await read('CT1.B');
    const ids = sent();
    expect(ids.at(-2)).toBe(ids[0]);
    expect(ids.at(-1)).not.toBe(ids[0]);
    // "Let in" is another question about the same code.
    await read('CT1.B', { letIn: true });
    expect(scan.mock.calls.at(-1)![1]).toMatchObject({ letIn: true, code: 'CT1.B' });
  });

  it('does not wait without internet', async () => {
    jest.spyOn(connection, 'isOnline').mockReturnValue(false);
    scan.mockRejectedValue(new Error('no internet'));
    expect(await read('CT1.C')).toEqual({ kind: 'offline' });
    expect(scan).toHaveBeenCalledTimes(1);
  });
});

describe('the invented world', () => {
  beforeEach(async () => {
    await resetWorld();
    await setTimeOfDay(21 * 60 + 12);
  });
  const codes = () => doorData().simulatedCodes!(MARGIN_NOTES_EVENT);
  const pick = async (label: string | RegExp) => {
    const code = codes().find((c) =>
      typeof label === 'string' ? c.label === label : label.test(c.label),
    );
    if (!code)
      throw new Error(
        `no code ${label}: ${codes()
          .map((c) => c.label)
          .join(', ')}`,
      );
    return doorData().scan(MARGIN_NOTES_EVENT, await code.read());
  };

  it('offers a host one code for each answer of the scanner', async () => {
    await playAsCustomer('p:zara');
    expect(codes().map((c) => c.label)).not.toContain('Same ticket again');
    const good = codes()[0]!;
    expect(await pick(good.label)).toMatchObject({ kind: 'in', guest: { name: good.label } });
    expect(await pick('Same ticket again')).toMatchObject({ kind: 'used' });
    expect(await pick('Payment not confirmed')).toMatchObject({
      kind: 'in',
      payment: { id: expect.any(String) },
    });
    expect(await pick('Somebody who blocked you')).toMatchObject({
      kind: 'in',
      guest: null,
      payment: null,
    });
    expect(await pick('Already used')).toMatchObject({ kind: 'used' });
    expect(await pick('For another event')).toEqual({ kind: 'otherEvent' });
    expect(await pick('Gave up their place')).toEqual({ kind: 'gaveUp', canLetIn: true });
    expect(await pick('Out of date')).toEqual({ kind: 'outOfDate' });
    expect(await pick('A punch card')).toEqual({ kind: 'punchCard' });
    expect(await pick('Not a Commotion code')).toEqual({ kind: 'outOfDate' });
    // The count is what the scans of it made.
    const door = (await simDoor.door(MARGIN_NOTES_EVENT))!;
    expect(door).toMatchObject({ here: 4, guests: 14 });
    expect(door.people.filter((p) => p.how === 'scan')).toHaveLength(4);
  });

  it('lets somebody in who gave up their place', async () => {
    await playAsCustomer('p:zara');
    const code = await codes()
      .find((c) => c.label === 'Gave up their place')!
      .read();
    expect(await doorData().scan(MARGIN_NOTES_EVENT, code)).toEqual({
      kind: 'gaveUp',
      canLetIn: true,
    });
    expect(await doorData().scan(MARGIN_NOTES_EVENT, code, { letIn: true })).toMatchObject({
      kind: 'in',
      guests: 15,
    });
  });

  it('has none for somebody who runs nothing, and no list', async () => {
    await playAsCustomer('hina');
    expect(await simDoor.door(MARGIN_NOTES_EVENT)).toBeNull();
    expect(await simDoor.doorCount(MARGIN_NOTES_EVENT)).toBeNull();
    expect(await pick(/^(?!Same)/)).toEqual({ kind: 'closed', why: 'notHost' });
  });

  it('gives a guest a ticket, and a host scans it when it shows', async () => {
    await playAsCustomer('ayesha');
    const answer = await simDoor.openTicket(MARGIN_NOTES_EVENT);
    expect(answer).toMatchObject({
      ok: true,
      ticket: { state: 'ready', freshFor: 120, name: 'Ayesha Rana', event: { ticket: true } },
    });
    expect(await simDoor.ticketState(MARGIN_NOTES_EVENT)).toEqual({ in: false, at: null });
    await hostScansTicket(MARGIN_NOTES_EVENT);
    expect(await simDoor.ticketState(MARGIN_NOTES_EVENT)).toMatchObject({ in: true });
    expect(await simDoor.openTicket(MARGIN_NOTES_EVENT)).toMatchObject({
      ticket: { state: 'in' },
    });
    expect(currentWorld()!.communities.attendance.at(-1)).toMatchObject({ how: 'scan' });
  });

  it('offers the counter an event ticket too, which opens nothing there', async () => {
    await playAsCounter('juniper');
    const ticket = simulatedCodes().find((c) => c.label === 'An event ticket')!;
    expect(codeForm(await ticket.read())).toBe('ticket');
  });
});

it('leads a host from the reminders to the scanner and to marking by hand', () => {
  for (const [name, page] of [
    ['scanTickets', 'scan'],
    ['markGuests', 'mark'],
  ] as const) {
    expect(noticeHref({ screen: name, communityId: 'margin-notes', eventId: 'read' })).toBe(
      `/organiser/margin-notes/event/read/${page}`,
    );
  }
  expect(noticeLook('organiser').tone).toBe('white');
});
