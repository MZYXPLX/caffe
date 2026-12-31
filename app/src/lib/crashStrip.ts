// What a crash report may say (docs/contracts/native.md, "Crash reports"). Links, screens and error
// messages can hold a secret code or something a person wrote. So a report is made again from the
// parts known to be harmless, whatever Sentry adds to it later, and every text in it goes through
// `stripText`. When in doubt, a part goes.
import type { Breadcrumb, ErrorEvent, Exception, StackFrame } from '@sentry/react-native';

const GONE = '[removed]';
const TEXT_MAX = 240;

/** The first part of an address that may stay: our own screens and links, and the server's parts. */
const FIRST_PARTS = new Set(
  (
    'ask-location ask-notifications check-in communities counter counter-setup explore gallery home ' +
    'leaderboard notifications organiser owner person preview profile redeem report-review ' +
    'sign-in wallet write-review c f i l go get auth functions realtime rest storage'
  ).split(' '),
);

/** "/i/K7P48QMX?from=x" becomes "/i/*". */
function stripPath(path: string): string {
  const parts = path
    .replace(/[?#].*$/s, '')
    .split('/')
    .filter(Boolean);
  if (!parts.length) return '/';
  const first = FIRST_PARTS.has(parts[0]!) ? parts[0]! : '*';
  return parts.length > 1 && first !== '*' ? `/${first}/*` : `/${first}`;
}

/** A link or a server address with every code, name and query taken out. */
export function stripAddress(address: string): string {
  const found = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(.*)$/is.exec(address);
  if (!found) return stripPath(address);
  const [, scheme, host, rest] = found as unknown as [string, string, string, string];
  // caffe://i/K7P48QMX: what stands where a host would is the first part of the path.
  if (!/^(https?|wss?)$/i.test(scheme)) return `${scheme}:/${stripPath(`${host}${rest}`)}`;
  const name = host.replace(/^.*@/, '');
  return `${scheme}://${/^[\w.:-]+$/.test(name) ? name : '*'}${stripPath(rest)}`;
}

/** A long run that mixes letters and digits, any four digits, or a code in capitals. */
const looksSecret = (run: string): boolean =>
  (/\d/.test(run) && /[a-z]/i.test(run)) || /\d{4}/.test(run) || /^[A-Z][A-Z-]{7,}$/.test(run);

/**
 * An error's message without anything secret or written by a person. `ownWords`: the message comes
 * from the JavaScript engine, where a quoted word is the name of something in our code.
 */
export function stripText(text: string, ownWords = false): string {
  const quoted = (inside: string) =>
    ownWords && /^[A-Za-z_$][\w$.]*$/.test(inside) ? `'${inside}'` : GONE;
  return (
    text
      .slice(0, 2000)
      // The engine shows a piece of the text it could not read.
      .replace(/(JSON Parse error:? [A-Za-z ]+).*$/s, '$1')
      .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>()]*/gi, stripAddress)
      .replace(
        /(^|[\s"'`(=,:])(\/(?!\/)[^\s"'`<>(),]+)/g,
        (_, before, path) => before + stripPath(path),
      )
      .replace(/\b([cfil]|go)\/[^\s"'`*]+/g, '$1/*')
      .replace(/[?&#][\w.~-]+=\S*/g, '')
      .replace(/\b(bearer|code|token|secret|password|pin|key)(["']?\s*[:=]\s*)\S+/gi, `$1$2${GONE}`)
      .replace(/\b(bearer|code|token|secret|password|pin)\s+(?!\d{1,3}\b)\S+/gi, `$1 ${GONE}`)
      // Quoted text, also when the closing mark is missing.
      .replace(/"([^"]*)(?:"|$)/g, (_, inside) => quoted(inside))
      .replace(/“([^”]*)(?:”|$)/g, (_, inside) => quoted(inside))
      .replace(/`([^`]*)(?:`|$)/g, (_, inside) => quoted(inside))
      .replace(
        /(^|[\s([{:=,])'((?:[^']|'(?=[a-z]))*)(?:'|$)/g,
        (_, before, inside) => before + quoted(inside),
      )
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, GONE)
      .replace(/\+?\d[\d ()-]{6,}\d/g, GONE)
      .replace(/\beyJ[\w.-]+/g, GONE)
      .replace(/[\w+/=~-]{4,}/g, (run) => (looksSecret(run) ? GONE : run))
      // Anything but Latin letters: our own messages have none.
      .replace(/[\u0370-\u1FFF\u2070-\uFFFF]+(\s+[\u0370-\u1FFF\u2070-\uFFFF]+)*/g, GONE)
      .slice(0, TEXT_MAX)
  );
}

/** A screen by its file's name, "communities/[id]", never by what stood in the address. */
export const screenName = (segments: readonly string[]): string =>
  segments
    .map((part) =>
      /^(\[(\.\.\.)?[A-Za-z]+\]|\([a-z]+\)|\+?[a-z]+(-[a-z]+)*)$/.test(part) ? part : '*',
    )
    .join('/') || 'home';

/** Only the names of the last screens are kept: no taps, no console, no requests. */
export function cleanBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (crumb.category !== 'screen') return null;
  return {
    category: 'screen',
    level: 'info',
    timestamp: crumb.timestamp,
    message: screenName((crumb.message ?? '').split('/')),
  };
}

function pick<T extends object>(from: T, keys: readonly string[]): Partial<T> {
  return Object.fromEntries(
    Object.entries(from).filter(([key, value]) => keys.includes(key) && value !== undefined),
  ) as Partial<T>;
}

/** The file's name in our bundle, or the last part of any other path. */
const fileName = (file: string): string =>
  /^app:\/\/\/[\w./-]*$/.test(file)
    ? file
    : (/[\w.-]+$/.exec(file.replace(/[?#].*$/s, ''))?.[0] ?? '*');

const cleanFrame = (frame: StackFrame): StackFrame => ({
  ...pick(frame, ['platform', 'lineno', 'colno', 'in_app', 'instruction_addr', 'debug_id']),
  ...pick(frame, ['addr_mode', 'image_addr', 'symbol_addr']),
  ...(frame.filename ? { filename: fileName(frame.filename) } : {}),
  ...(frame.module && /^[\w$./-]+$/.test(frame.module) ? { module: frame.module } : {}),
  ...(frame.function && /^[\w$.<>[\]() :?+-]{1,200}$/.test(frame.function)
    ? { function: frame.function }
    : {}),
});

/** Errors whose message the JavaScript engine writes. */
const ENGINE_ERRORS = ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError'];

function cleanException(exception: Exception): Exception {
  const type = /^[\w.$ ]{1,80}$/.test(exception.type ?? '') ? exception.type : 'Error';
  return {
    type,
    value: stripText(exception.value ?? '', ENGINE_ERRORS.includes(type ?? '')),
    ...(exception.mechanism
      ? {
          mechanism: {
            type: exception.mechanism.type,
            ...pick(exception.mechanism, ['handled', 'synthetic', 'exception_id', 'parent_id']),
          },
        }
      : {}),
    ...(exception.stacktrace?.frames
      ? { stacktrace: { frames: exception.stacktrace.frames.map(cleanFrame) } }
      : {}),
  };
}

/** What helps to repeat a fault. Not the phone's own name, its language or its time zone. */
const CONTEXTS: Record<string, readonly string[]> = {
  app: ['app_identifier', 'app_version', 'app_build', 'in_foreground'],
  device: [
    ...['manufacturer', 'brand', 'family', 'model', 'arch', 'simulator'],
    ...['memory_size', 'free_memory', 'low_memory'],
  ],
  os: ['name', 'version'],
  react_native_context: ['js_engine', 'hermes_version', 'react_native_version', 'expo'],
};

/** The report as it is sent. Null, so nothing is sent, when it cannot be cleaned. */
export function cleanReport(event: ErrorEvent): ErrorEvent | null {
  try {
    const contexts = Object.entries(event.contexts ?? {}).flatMap(([name, context]) =>
      context && CONTEXTS[name] ? [[name, pick(context, CONTEXTS[name])]] : [],
    );
    return {
      type: undefined,
      ...pick(event, ['event_id', 'timestamp', 'platform', 'level', 'release', 'dist']),
      ...pick(event, ['environment', 'sdk', 'sdkProcessingMetadata']),
      ...(event.message ? { message: stripText(event.message) } : {}),
      ...(event.exception?.values
        ? { exception: { values: event.exception.values.map(cleanException) } }
        : {}),
      breadcrumbs: (event.breadcrumbs ?? []).flatMap((crumb) => cleanBreadcrumb(crumb) ?? []),
      contexts: Object.fromEntries(contexts),
      tags: pick(event.tags ?? {}, ['screen', 'update', 'event.origin', 'event.environment']),
      ...(event.debug_meta?.images
        ? {
            debug_meta: {
              images: event.debug_meta.images.map((image) => ({
                ...image,
                ...('code_file' in image && image.code_file
                  ? { code_file: fileName(image.code_file) }
                  : {}),
              })),
            },
          }
        : {}),
    } as ErrorEvent;
  } catch {
    return null;
  }
}

/**
 * A crash of the phone's native code is sent by Sentry's Android and iPhone parts, which cannot run
 * the code above. They can leave out a crash by its message: one with an address, a query, an email
 * address or a long code in it is not reported at all.
 */
export const NEVER_FROM_NATIVE: RegExp[] = [
  /:\/\//,
  /[?&][A-Za-z_-]+=/,
  /[^\s@]+@[^\s@]+\.[A-Za-z]{2}/,
  /(?=[\w-]*\d)[\w-]{32}/,
];
