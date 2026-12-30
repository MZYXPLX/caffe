// What run.mjs does when a flow goes silent: Maestro prints no new step for SILENT ms, or stops without
// naming a step that failed. No check has failed then, so somebody has to say who stopped answering:
// Maestro, the phone or the app. `ask` finds out and keeps the proof, `restore` gives the next flow a
// clean phone. An app that froze or stopped is a failure of the app, whatever Maestro did.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * How long a flow may print nothing. The longest a check in flows/ may wait is 90 s. Maestro gives up
 * on its driver after 120 s, and what it waits for can only be seen before that.
 */
export const SILENT = 110_000;

const DRIVER = 'dev.mobile.maestro';
const DRIVER_PACKAGES = [DRIVER, `${DRIVER}.test`];
/** Two pages that look different and need nobody signed in. Only JavaScript can open them. */
const LINKS = ['caffe://profile/blocked', 'caffe://preview'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `phone`: { adb, serial, javaHome, env, app, maestro } from run.mjs, `app` being the app's id. */
export function silence({ adb: ADB, serial, javaHome, env, app, maestro }) {
  /** Runs one command that may never answer: always comes back, with what it said and how long it took. */
  const say = (file, args, seconds, encoding = 'utf8') =>
    new Promise((resolve) => {
      const started = Date.now();
      execFile(
        file,
        args,
        { env, encoding, timeout: seconds * 1000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
        (error, stdout, stderr) =>
          resolve({
            ok: !error,
            late: Boolean(error?.killed),
            out: stdout,
            text: encoding === 'utf8' ? `${stdout}${stderr}` : '',
            took: Date.now() - started,
          }),
      );
    });
  const adb = (seconds, ...args) => say(ADB, ['-s', serial, ...args], seconds);
  const shell = (seconds, line) => adb(seconds, 'shell', line);
  const pidOf = async (name) => (await shell(10, `pidof ${name}`)).out.trim().split(' ')[0];

  /** The screen as points of colour. The top is left out: the clock changes by itself. */
  async function picture() {
    const { out, ok } = await say(ADB, ['-s', serial, 'exec-out', 'screencap'], 15, 'buffer');
    if (!ok || out.length < 16) return null;
    const width = out.readUInt32LE(0);
    const height = out.readUInt32LE(4);
    const points = out.subarray(out.length - width * height * 4);
    return points.subarray(width * 4 * Math.round(height / 20));
  }

  /** Whether two pictures show different pages: a blinking caret is far below one point in a hundred. */
  function differs(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if (a.readUInt32LE(i) !== b.readUInt32LE(i)) changed += 1;
    return changed > a.length / 4 / 100;
  }

  /** Does something and waits for the screen to change. Returns the milliseconds, or null if it never did. */
  async function changes(act, seconds) {
    const before = await picture();
    const started = Date.now();
    await act();
    while (Date.now() - started < seconds * 1000) {
      if (differs(before, await picture())) return Date.now() - started;
      await sleep(500);
    }
    return null;
  }

  /** Where Maestro itself was waiting: the frames of its own code in the thread that runs the flow. */
  function waitingIn(threads) {
    const block = threads.split(/\r?\n\r?\n/).find((one) => /\bat maestro\.(drivers|android|Maestro|orchestra)/.test(one));
    if (!block) return '';
    const frames = [...block.matchAll(/\bat (?:\S+\/)?([\w.$<>]+)\(/g)].map((match) => match[1]);
    const own = frames.filter((frame) => /^(maestro|dadb)\./.test(frame) && !/\$|metrics/i.test(frame));
    return [frames[0], ...own.slice(0, 3)].filter(Boolean).join(' < ');
  }

  /**
   * Asks the phone, the app and Maestro what they are doing, while Maestro is still waiting if it can be
   * (`alive`), and keeps every answer in `dir`. `opened`: the flow had opened the app. `stop` ends Maestro. Returns { app: 'fine' | 'frozen' |
   * 'stopped' | 'unknown', words }: only 'fine' and 'unknown' may be followed by a second run.
   */
  async function ask(dir, { alive, opened, stop }) {
    fs.mkdirSync(dir, { recursive: true });
    const keep = (name, text) => fs.writeFileSync(path.join(dir, name), text);
    const words = [];

    // Maestro first: it may give up on its own at any moment.
    if (alive) {
      const jdk = (tool) => path.join(javaHome, 'bin', tool);
      const java = (await say(jdk('jps'), ['-l'], 20)).out.match(/^(\d+) maestro\.cli/m)?.[1];
      const threads = java ? (await say(jdk('jstack'), [java], 30)).text : '';
      keep('maestro-threads.txt', threads || 'Maestro did not answer.');
      const where = waitingIn(threads);
      if (where) words.push(`Maestro waited in ${where}`);
    }

    // The phone, then the app. Android runs this dump on the app's main thread and gives up after 5 s.
    const phone = await shell(15, 'echo here; cat /proc/loadavg /proc/meminfo');
    const now = await pidOf(app);
    const main = await shell(25, `dumpsys activity ${app}`);
    const answered = /View Hierarchy/i.test(main.text) && !/Failure while dumping|Got a RemoteException/i.test(main.text);
    const crash = (await shell(20, 'logcat -b crash -d')).text;
    keep('app-activity.txt', `Took ${main.took} ms.\n${main.text}`);

    // What every thread of the app and of Maestro's driver was doing. Needs root, which this image allows.
    const driver = await pidOf(DRIVER);
    for (const [name, id] of [['app', now], ['driver', driver]]) {
      if (!id) continue;
      const java = await shell(40, `su 0 debuggerd -j ${id}`);
      const native = await shell(40, `su 0 debuggerd -b ${id}`);
      keep(`${name}-threads.txt`, `${java.text}\n\n===== native =====\n\n${native.text}`);
    }
    const looks = [
      `ps -A -o PID,PPID,RSS,PCPU,STAT,NAME --sort=-rss | head -40`,
      'top -b -H -n 2 -d 3 -m 25',
      `dumpsys meminfo ${app}`,
      'dumpsys activity lastanr',
      'dumpsys accessibility',
      'dumpsys input | tail -60',
      'cat /proc/net/tcp6 /proc/net/tcp | head -40',
    ];
    const parts = [`===== the phone, in ${phone.took} ms =====\n${phone.text}`];
    for (const line of looks) {
      const { text, took, late } = await shell(25, line);
      parts.push(`===== ${line}, in ${took} ms${late ? ', NO ANSWER' : ''} =====\n${text}`);
    }
    keep('phone.txt', parts.join('\n'));
    keep('logcat-all.txt', (await shell(40, 'logcat -b all -d -v threadtime')).text.slice(-4_000_000));

    // Without Maestro: does the app still do what it is told? The phone must be free of its driver first.
    await stop();
    await dropDriver();
    const links = [];
    for (const link of LINKS) {
      links.push(await changes(() => shell(20, `am start -a android.intent.action.VIEW -d ${link} ${app}`), 20));
    }
    const touch = await changes(() => shell(15, 'input swipe 360 1000 360 400 200'), 10);

    const ms = (value) => (value === null ? 'no answer' : `${value} ms`);
    const here = phone.ok && /here/.test(phone.text);
    let state = 'fine';
    if (!here) {
      state = 'unknown';
      words.push('the phone itself did not answer');
    } else if ((opened && !now) || crash.includes(app)) {
      state = 'stopped';
      words.push('THE APP HAD STOPPED: see app-activity.txt and logcat-all.txt');
    } else {
      // One link is enough: a phone in counter mode opens only the second.
      if ((now && !answered) || links.every((one) => one === null)) state = 'frozen';
      words.push(
        `${state === 'fine' ? 'the app was fine' : 'THE APP WAS FROZEN'}: its main thread answered in ` +
          `${answered ? `${main.took} ms` : now ? 'no answer' : 'no time, as it was not open yet'}, two links in ${links.map(ms).join(' and ')}, a swipe in ${ms(touch)}`,
      );
    }
    keep('verdict.txt', `${words.join('.\n')}.\n`);
    return { app: state, words: words.join('; ') };
  }

  /**
   * After a Maestro that was stopped: takes its driver off the phone and its name out of Maestro's list, as
   * it does itself at a normal end. While it is on that list, for 21 s, the next Maestro takes the phone's
   * driver for one in use, starts none of its own and dies at once ("Device server died").
   */
  async function dropDriver() {
    const list = path.join(os.homedir(), '.maestro', 'sessions');
    if (fs.existsSync(list)) {
      const others = fs.readFileSync(list, 'utf8').split('\n').filter((line) => !line.includes(`_${serial}_`));
      fs.writeFileSync(list, others.join('\n'));
    }
    for (const name of DRIVER_PACKAGES) await shell(15, `am force-stop ${name}`);
    for (const name of DRIVER_PACKAGES) await shell(30, `pm uninstall ${name}`);
    await adb(10, 'forward', '--remove-all');
    return !(await pidOf(DRIVER));
  }

  /** Whether a new Maestro can read the screen. */
  const reads = async () => {
    const { out } = await say(...maestro(['--device', serial, 'hierarchy', '--compact']), 60);
    return /resource-id=/.test(out);
  };

  /** After Maestro was stopped or lost: a phone the next flow can start on. Returns what it took. */
  async function restore() {
    const gone = await dropDriver();
    await shell(15, `am force-stop ${app}`);
    await shell(15, 'input keyevent HOME');
    if (gone && (await reads())) return 'the driver was put on again';
    await adb(30, 'reboot');
    await sleep(10_000);
    const end = Date.now() + 5 * 60_000;
    while (Date.now() < end && (await shell(10, 'getprop sys.boot_completed')).out.trim() !== '1') await sleep(3000);
    await sleep(15_000);
    await dropDriver();
    return (await reads()) ? 'the phone was started again' : 'the phone still does not answer Maestro after a restart';
  }

  return { ask, restore, clean: dropDriver };
}
