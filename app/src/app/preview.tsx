// Dev and staging only: the simulated world's controls (D63) and the canvas's boards. The whole
// app runs on one world on this phone: who is signed in, where they stand, the time, and what the
// simulated barista does are set here, and every screen follows. A board resets the world and sets
// what it draws. Opened from the small Preview link at the bottom of Home, and from the bar under
// the counter phone's screens. The build's status lines are at its top. A link can ask for some of
// its parts only, by their titles: /preview?part=location,simulated-barista (the flows in e2e do).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { View } from 'react-native';

import { EnvStatus } from '../components/EnvStatus';
import { FormScreen } from '../components/FormScreen';
import { Body, Button, FilterChip, Heading, PhoneField, Text, ToggleRow } from '../components/ui';
import { PaymentControls } from '../components/payments/PaymentControls';
import { DoorControls } from '../components/tickets/DoorControls';
import {
  LiveVerificationControls,
  VerificationControls,
} from '../components/verify/VerificationControls';
import { liveCafes } from '../data/live/source';
import { realDataOn, setRealData } from '../data/realData';
import {
  BOARD_SECTIONS,
  counterAddCustomer,
  counterIsLive,
  counterUndoLast,
  currentWorld,
  findBoard,
  loadWorld,
  ownerAt,
  pinsAt,
  PLAYABLE_COUNTERS,
  playAsCounter,
  playAsCustomer,
  playSignedOut,
  refusalText,
  resetWorld,
  sessionAccount,
  setConnection,
  setCounter,
  setOldVersion,
  type Connection,
  setLocation,
  setServices,
  setTimeOfDay,
  skipAhead,
  skipToNextMonth,
  startLaunchDay,
  turnOffCounterAsCommotion,
  watchWorld,
  worldAllowed,
  worldNow,
  type Board,
  type BoardRoute,
  type JsonObject,
  type Location,
  type World,
} from '../data/sim';
import { getAppEnv } from '../lib/appEnv';
import { COUNTER_PATH, startAt, useCounterMode } from '../lib/counterMode';
import { clock, longDay } from '../lib/dates';
import { LEADERBOARD_SHOWN, setFirstVersion, useFirstVersion } from '../lib/firstVersion';
import { formatE164, normalisePkMobile, pkMobileError } from '../lib/phone';
import { PHONE_CODES } from '../lib/phoneCodes';
import { reloadApp } from '../lib/updates';
import { space } from '../theme';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** The places the customer can stand. */
const LOCATIONS: { label: string; location: Location }[] = [
  { label: 'At Grove', location: { kind: 'cafe', cafeId: 'grove-coffee' } },
  { label: 'At Juniper', location: { kind: 'cafe', cafeId: 'juniper' } },
  { label: 'At Fernhouse', location: { kind: 'cafe', cafeId: 'fernhouse' } },
  { label: 'At Lantern', location: { kind: 'cafe', cafeId: 'lantern' } },
  { label: 'At Lantern Model Town', location: { kind: 'cafe', cafeId: 'lantern-model-town' } },
  { label: 'In Gulberg III', location: { kind: 'spot' } },
  { label: 'Away from cafés', location: { kind: 'away' } },
  { label: 'Location off', location: { kind: 'off' } },
  { label: "The phone's own", location: { kind: 'phone' } },
];

const sameLocation = (a: Location, b: Location) =>
  a.kind === b.kind && (a.kind !== 'cafe' || (b.kind === 'cafe' && a.cafeId === b.cafeId));

const SCAN_DRINKS = [0, 1, 2, 3, 15];
/** How many messages and pushes are listed. */
const SENT_SHOWN = 6;

/** The world, as it changes. */
function useWorld(): World | null {
  const [world, setWorld] = useState<World | null>(() => currentWorld());
  const [, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    const read = () => {
      if (active) setWorld(currentWorld());
    };
    const stop = watchWorld(null, read);
    loadWorld().then(read, () => {});
    // The world's clock runs: the time shown moves on.
    const timer = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => {
      active = false;
      stop();
      clearInterval(timer);
    };
  }, []);
  return world;
}

const punchCount = (n: number) => (n === 1 ? '1 punch' : `${n} punches`);

/** Someone's name in the world, or what there is instead. */
const calledIn = ({ name, phone }: { name: string | null; phone: string | null }): string =>
  name ?? (phone ? formatE164(phone) : 'No name yet');

/** What the counter's answer means, in a line. */
function counterLine(result: JsonObject | null): string {
  if (!result) return 'Nothing to do.';
  switch (result.status) {
    case 'undone':
      return LEADERBOARD_SHOWN
        ? `Undone: ${punchCount(Number(result.punches_removed))} and ${String(result.xp_removed)} XP taken off.`
        : `Undone: ${punchCount(Number(result.punches_removed))} taken off.`;
    case 'added':
      return result.invite_sent
        ? 'Added. The invite went by WhatsApp: it shows on the banner.'
        : 'Added. An invite went to this number today already.';
    default:
      return refusalText(result);
  }
}

/** The last messages and pushes, newest first: a code stays here after its banner has gone. */
function latestSent(world: World): { id: string; line: string }[] {
  const nameOf = (userId: string) => {
    const account = world.auth.accounts.find((a) => a.id === userId);
    return account ? calledIn(account) : 'Someone';
  };
  return [
    ...world.inbox.messages.map((m) => ({
      id: m.id,
      at: m.at,
      line: `WhatsApp to ${formatE164(m.to)}: ${m.text}`,
    })),
    ...world.inbox.pushes.map((p) => ({
      id: p.id,
      at: p.at,
      line: `Notification to ${nameOf(p.userId)}: ${p.title}. ${p.body}`,
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, SENT_SHOWN);
}

export default function PreviewScreen() {
  const router = useRouter();
  const mode = useCounterMode();
  // Opened from the counter's bar, this page lies over the counter and not over the tabs.
  const [overCounter] = useState(mode === 'on');
  const allowed = getAppEnv() !== 'prod' && worldAllowed();
  const asked = useAskedBoard(allowed);
  const { part } = useLocalSearchParams<{ part?: string }>();

  const go = useCallback(
    (route: BoardRoute) => {
      // Cast: typed routes are generated by the dev server and are absent in CI.
      const to = (route.params
        ? { pathname: route.pathname, params: route.params }
        : route.pathname) as unknown as Href;
      if (route.alone || (route.tab && overCounter)) startAt(router, to);
      else if (route.tab) router.dismissTo(to);
      else router.push(to);
    },
    [router, overCounter],
  );

  // /preview?board=5.1 opens that board at once, and n=2 the second board with that number
  // (scripts/shoot-boards.mjs). It opens once, even if the router changes; a link to another board
  // opens that one, also while this page is in front.
  const opened = useRef<Board | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    const { board } = asked;
    if (!board || opened.current === board) return;
    opened.current = board;
    board.open().then(
      (route) => {
        setFailed(null);
        go(route);
      },
      (error: unknown) => setFailed(`${board.label} did not open: ${String(error)}`),
    );
  }, [asked, go]);

  if (!allowed) return <Redirect href={'/explore' as Href} />;
  const back = () => {
    if (overCounter && mode !== 'on') startAt(router, '/explore' as Href);
    else if (router.canGoBack()) router.back();
    else router.replace('/explore' as Href);
  };

  if (part) {
    return (
      <AskedParts.Provider value={part.split(',')}>
        <FormScreen key={part} testID={`preview-${part}`} title="Preview" onBack={back}>
          <FirstVersionControls />
          <WorldControls onCounter={() => startAt(router, COUNTER_PATH as Href)} />
        </FormScreen>
      </AskedParts.Provider>
    );
  }

  return (
    <FormScreen testID="preview" title="Preview" onBack={back}>
      {/* Which environment, whether the server answered, and which code is running. */}
      <View>
        <EnvStatus appEnv={getAppEnv()} />
      </View>
      <Body color="textMuted">
        The app runs on a simulated world on this phone: it keeps its state when the app closes. The
        cafés, people and numbers are invented.
      </Body>
      {asked.missing ? (
        <Text
          color="danger"
          accessibilityRole="alert"
        >{`There is no board ${asked.missing}.`}</Text>
      ) : null}
      {failed ? (
        <Text color="danger" accessibilityRole="alert">
          {failed}
        </Text>
      ) : null}
      <RealDataControls
        onCheckIn={(cafeId) =>
          router.push({ pathname: '/check-in', params: { cafe: cafeId } } as unknown as Href)
        }
      />
      <FirstVersionControls />
      <WorldControls onCounter={() => startAt(router, COUNTER_PATH as Href)} />
      <View style={{ gap: space[2] }}>
        <Heading level="section">Boards</Heading>
        <Body small color="textMuted">
          Opening a board resets the world.
        </Body>
      </View>
      {BOARD_SECTIONS.map((section) => (
        <View key={section.title} style={{ gap: space[2] }}>
          <Heading level="section">{section.title}</Heading>
          {section.note ? (
            <Body small color="textMuted">
              {section.note}
            </Body>
          ) : null}
          {section.boards.map((board) => (
            <Button
              key={board.label}
              variant="secondary"
              size="compact"
              label={board.label}
              onPress={() => {
                void board.open().then(go);
              }}
            />
          ))}
        </View>
      ))}
      <View style={{ gap: space[2] }}>
        <Heading level="section">Design</Heading>
        <Button
          variant="secondary"
          size="compact"
          label="Component gallery"
          onPress={() => router.push('/gallery' as Href)}
        />
      </View>
    </FormScreen>
  );
}

/** The board the page's URL asks for. */
function useAskedBoard(allowed: boolean): { board: Board | null; missing: string | null } {
  const { board: number, n } = useLocalSearchParams<{ board?: string; n?: string }>();
  return useMemo(() => {
    if (!allowed || typeof number !== 'string' || !number) return { board: null, missing: null };
    const board = findBoard(number, Number(n ?? 1) || 1);
    return { board, missing: board ? null : number };
  }, [allowed, number, n]);
}

function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>;
}

/** The parts the page's URL asks for, or null for the whole page. */
const AskedParts = createContext<string[] | null>(null);

/** Something that belongs to a part: not there when the URL asks for others. */
function InPart({ title, children }: { title: string; children: ReactNode }) {
  const asked = useContext(AskedParts);
  return !asked || asked.includes(title.toLowerCase().replaceAll(' ', '-')) ? children : null;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <InPart title={title}>
      <View style={{ gap: space[2] }}>
        <Text weight="semibold">{title}</Text>
        {children}
      </View>
    </InPart>
  );
}

/**
 * "Real data" (A1): the screens read the caffe-dev test server, and sign-in uses it, until it is
 * switched back. The app restarts on each change. With it on, Show my card at each live café
 * opens from here, as Explore and the café page do not read the server yet.
 */
function RealDataControls({ onCheckIn }: { onCheckIn: (cafeId: string) => void }) {
  const [on] = useState(realDataOn);
  const [cafes, setCafes] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!on) return;
    let active = true;
    liveCafes().then(
      (found) => active && setCafes(found),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [on]);

  const choose = (next: boolean) => {
    if (next === on) return;
    setRealData(next);
    void reloadApp();
  };

  return (
    <Part title="Data">
      <Row>
        <FilterChip label="Simulated world" selected={!on} onPress={() => choose(false)} />
        <FilterChip label="Real data" selected={on} onPress={() => choose(true)} />
      </Row>
      <Body small color="textMuted">
        {on
          ? 'The screens read the caffe-dev test server, and sign-in uses it too. What you do is kept there.'
          : 'The screens read the simulated world. Real data reads the caffe-dev test server instead; the app restarts.'}
      </Body>
      {cafes.map((cafe) => (
        <Button
          key={cafe.id}
          variant="secondary"
          size="compact"
          label={`Show my card at ${cafe.name}`}
          onPress={() => onCheckIn(cafe.id)}
        />
      ))}
      {on ? <LiveVerificationControls /> : null}
    </Part>
  );
}

/** What a production build shows, seen in this build. */
function FirstVersionControls() {
  const on = useFirstVersion();
  return (
    <Part title="Version">
      <Row>
        <FilterChip label="Whole app" selected={!on} onPress={() => setFirstVersion(false)} />
        <FilterChip label="First version" selected={on} onPress={() => setFirstVersion(true)} />
      </Row>
      <Body small color="textMuted">
        The first version is what a production build shows: everything but Help, reports of a
        community or an event, and what waits for pushes. It works on real data and on the simulated
        world.
      </Body>
    </Part>
  );
}

const CONNECTIONS: { label: string; connection: Connection }[] = [
  { label: 'Online', connection: 'online' },
  { label: 'No internet', connection: 'offline' },
  { label: 'Never opened', connection: 'nothingSaved' },
  { label: 'Server down', connection: 'down' },
  { label: 'Slow', connection: 'slow' },
  { label: 'Slow, first open', connection: 'slowFirst' },
];

function WorldControls({ onCounter }: { onCounter: () => void }) {
  const world = useWorld();
  const [number, setNumber] = useState('');
  const [numberError, setNumberError] = useState<string | undefined>();
  const [line, setLine] = useState<string | null>(null);

  if (!world) return <Body color="textMuted">Loading the world.</Body>;

  const person = sessionAccount(world);
  const now = new Date(worldNow(world));
  const sent = latestSent(world);
  const { services, side, counter } = world.settings;
  // Never the name alone: that is what the button of the same person says, and a flow taps by it.
  const personLine = person
    ? `${person.name ?? 'No name yet'}, ${person.phone ? formatE164(person.phone) : 'no number'}`
    : 'Nobody is signed in.';
  const { phone } = world.counter;
  const pinsCafe =
    PLAYABLE_COUNTERS.find((c) => c.cafeId === phone?.cafeId) ?? PLAYABLE_COUNTERS[0];
  const owner = pinsCafe ? ownerAt(world, pinsCafe.cafeId) : null;

  async function add() {
    const mobile = normalisePkMobile(number);
    if (!mobile) {
      setNumberError(pkMobileError(number));
      return;
    }
    setNumberError(undefined);
    const result = await counterAddCustomer('grove-coffee', mobile, 1);
    setLine(counterLine(result));
  }

  return (
    <View style={{ gap: space[5] }}>
      <InPart title="World">
        <Heading level="section">The world</Heading>
      </InPart>

      <Part title="How full">
        <Row>
          <FilterChip
            label="Every café"
            selected={!world.catalogue.only}
            onPress={() => {
              setLine(null);
              void resetWorld();
            }}
          />
          <FilterChip
            label="Launch day"
            selected={Boolean(world.catalogue.only)}
            onPress={() => {
              setLine(null);
              void startLaunchDay();
            }}
          />
        </Row>
        <Body small color="textMuted">
          {`Launch day starts the world again with 4 cafés, none ranked, 5 people${LEADERBOARD_SHOWN ? ' with XP, one challenge' : ''} and one community. Hina owns Grove Coffee and Hira runs Margin Notes.`}
        </Body>
      </Part>

      <Part title="Services">
        <Row>
          <FilterChip
            label="Simulated"
            selected={services === 'simulated'}
            onPress={() => void setServices('simulated')}
          />
          <FilterChip
            label="Test server"
            selected={services === 'server'}
            onPress={() => void setServices('server')}
          />
        </Row>
        <Body small color="textMuted">
          {services === 'server'
            ? `Sign-in uses the caffe-dev test server. The screens still read the world's person: ${personLine}`
            : 'Sign-in is simulated: any +92 number works, and the code comes on the banner as a WhatsApp message.'}
        </Body>
      </Part>

      <Part title="Connection">
        <Row>
          {CONNECTIONS.map(({ label, connection }) => (
            <FilterChip
              key={connection}
              label={label}
              selected={(world.settings.connection ?? 'online') === connection}
              onPress={() => void setConnection(connection)}
            />
          ))}
          <FilterChip
            label="Old version"
            selected={Boolean(world.settings.oldVersion)}
            onPress={() => void setOldVersion(!world.settings.oldVersion)}
          />
        </Row>
        <Body small color="textMuted">
          No internet keeps what the app had. Never opened has nothing kept. Server down does not
          answer.
        </Body>
      </Part>

      <Part title="On the phone">
        <Body small>{personLine}</Body>
        <Row>
          {world.auth.accounts.map((account) => (
            <FilterChip
              key={account.id}
              label={calledIn(account)}
              selected={side === 'customer' && person?.id === account.id}
              onPress={() => void playAsCustomer(account.id)}
            />
          ))}
          <FilterChip
            label="Signed out"
            selected={side === 'customer' && person === null}
            onPress={() => void playSignedOut()}
          />
        </Row>
      </Part>

      <Part title="Counter phone">
        {services === 'server' ? (
          <Body small color="textMuted">
            On the test server a real counter phone is used: an owner makes a code in Manage café,
            and this phone takes it in Settings.
          </Body>
        ) : (
          <>
            <Body small color="textMuted">
              Opens a café&apos;s counter phone. The customer stays signed in, and a shift stays
              open, while the other side shows.
            </Body>
            <Row>
              {PLAYABLE_COUNTERS.map((cafe) => (
                <FilterChip
                  key={cafe.cafeId}
                  label={`Counter at ${cafe.cafeName}`}
                  selected={side === 'counter' && phone?.cafeId === cafe.cafeId}
                  onPress={() => {
                    void playAsCounter(cafe.cafeId).then(onCounter);
                  }}
                />
              ))}
            </Row>
            {pinsCafe ? (
              <Body small testID="counter-pins">
                {`Invented PINs at ${pinsCafe.cafeName}: ${pinsAt(world, pinsCafe.cafeId).join(', ')}.`}
              </Body>
            ) : null}
            {owner && pinsCafe ? (
              <Body small color="textMuted">
                {`${owner} owns ${pinsCafe.cafeName}: play as them to make a code for its counter phone, or to turn it off.`}
              </Body>
            ) : null}
            {counterIsLive(world) ? (
              <Button
                testID="counter-off-as-caffe"
                variant="secondary"
                size="compact"
                label="Turn the counter off, as the Commotion team"
                onPress={() => void turnOffCounterAsCommotion()}
              />
            ) : null}
          </>
        )}
      </Part>

      <Part title="Location">
        <Row>
          {LOCATIONS.map((option) => (
            <FilterChip
              key={option.label}
              label={option.label}
              selected={sameLocation(world.place.location, option.location)}
              onPress={() => void setLocation(option.location)}
            />
          ))}
        </Row>
      </Part>

      <Part title="Clock">
        <Body small>{`${longDay(now)}, ${clock(now)}`}</Body>
        <Row>
          <FilterChip label="5 pm" selected={false} onPress={() => void setTimeOfDay(17 * 60)} />
          <FilterChip
            label="+10 min"
            selected={false}
            onPress={() => void skipAhead(10 * MINUTE)}
          />
          <FilterChip label="+1 day" selected={false} onPress={() => void skipAhead(DAY)} />
          <FilterChip label="+7 days" selected={false} onPress={() => void skipAhead(7 * DAY)} />
          <FilterChip label="+85 days" selected={false} onPress={() => void skipAhead(85 * DAY)} />
          <FilterChip label="Next month" selected={false} onPress={() => void skipToNextMonth()} />
        </Row>
      </Part>

      <Part title="Simulated barista">
        <Body small color="textMuted">
          While a customer is on the phone, the café&apos;s first barista does these. Drinks scanned
          when the code of a card shows. 0: nobody scans.
        </Body>
        <Row>
          {SCAN_DRINKS.map((drinks) => (
            <FilterChip
              key={drinks}
              label={String(drinks)}
              selected={counter.scanDrinks === drinks}
              onPress={() => void setCounter({ scanDrinks: drinks })}
            />
          ))}
        </Row>
        <ToggleRow
          label="Redeem a reward code that shows"
          value={counter.redeem}
          onValueChange={(redeem) => void setCounter({ redeem })}
        />
        <ToggleRow
          label="A host scans a ticket that shows"
          value={counter.scanTicket ?? false}
          onValueChange={(scanTicket) => void setCounter({ scanTicket })}
        />
        <Button
          variant="secondary"
          size="compact"
          label="Undo the last visit"
          onPress={() => {
            void counterUndoLast().then((result) => setLine(counterLine(result)));
          }}
        />
        {PHONE_CODES ? (
          <>
            <PhoneField
              testID="add-customer-number"
              value={number}
              onChangeText={(text) => {
                setNumber(text);
                if (numberError) setNumberError(undefined);
              }}
              helper="Add a customer at Grove Coffee by number, with 1 drink."
              error={numberError}
            />
            <Button variant="secondary" size="compact" label="Add the customer" onPress={add} />
          </>
        ) : null}
        {line ? <Body small>{line}</Body> : null}
      </Part>

      <InPart title="Verification">
        <VerificationControls />
      </InPart>

      <InPart title="Payments">
        <PaymentControls />
      </InPart>

      <InPart title="Your ticket">
        <DoorControls />
      </InPart>

      <Part title="Messages and notifications">
        {sent.length === 0 ? (
          <Body small color="textMuted">
            Nothing sent yet.
          </Body>
        ) : null}
        {sent.map((item) => (
          <Body key={item.id} small color="textMuted">
            {item.line}
          </Body>
        ))}
      </Part>

      <InPart title="Reset">
        <Button
          variant="secondary"
          size="compact"
          label="Reset the world"
          onPress={() => {
            setLine(null);
            void resetWorld();
          }}
        />
      </InPart>
    </View>
  );
}
