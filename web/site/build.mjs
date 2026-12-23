// Puts the site together in web/site/dist, with the account deletion page beside it. No packages.
//   node web/site/build.mjs --draft   for reading: gaps show as TO FILL, every page says it is a draft
//   node web/site/build.mjs           for publishing: refuses while anything is still to fill
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DELETE_ACCOUNT = join(HERE, '..', 'delete-account');
const NOT_PUBLISHED = /^(README\.md|config\.example\.js|.*\.test\.js)$/;
const DRAFT = '<p class="draft">Draft for the owner and a lawyer to read. These words do not apply yet.</p>';

const STORES = {
  ios: { name: 'App Store', hosts: ['apps.apple.com', 'testflight.apple.com'] },
  android: { name: 'Google Play', hosts: ['play.google.com'] },
};

/** What a gap becomes on the page: its value, or a mark that says what is missing. */
function gapText(key, { what, value }) {
  if (!value) return `<mark>TO FILL: ${what}</mark>`;
  return key === 'email' ? `<a href="mailto:${value}">${value}</a>` : value;
}

function storeText(key, address) {
  const { name, hosts } = STORES[key];
  if (!address) return `<p data-store="${key}">Commotion is not on ${key === 'ios' ? 'the App Store' : name} yet.</p>`;
  const url = new URL(address);
  if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) {
    throw new Error(`config.json: ${address} is not an address of ${name}.`);
  }
  return `<a class="button" data-store="${key}" href="${url.href.replaceAll('&', '&amp;')}">${name}</a>`;
}

// The links that open the app: one-time card, friend, team and community invite. `?*` wants a code.
const APP_LINKS = ['/c/?*', '/f/?*', '/l/?*', '/i/?*'];

/**
 * The two files that let those links open the app. An app whose values are missing is left out, and
 * so is a file with no app in it; `missing` says what that means for the live app.
 */
function linkFiles({ appleTeamId, apps }) {
  if (appleTeamId && !/^[A-Z0-9]{10}$/.test(appleTeamId)) {
    throw new Error('config.json: appleTeamId is 10 capital letters and digits.');
  }
  const missing = [];
  const android = [];
  for (const [id, { live, androidCertificates }] of Object.entries(apps)) {
    for (const value of androidCertificates) {
      if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(value)) {
        throw new Error(`config.json: ${value} is not a SHA-256 certificate fingerprint (${id}).`);
      }
    }
    if (live && !appleTeamId) {
      missing.push(`appleTeamId is empty in config.json. Links will not open ${id} on an iPhone.`);
    }
    if (live && !androidCertificates.length) {
      missing.push(`androidCertificates of ${id} is empty in config.json. Links will not open it on Android.`);
    }
    if (androidCertificates.length) {
      android.push({
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: id, sha256_cert_fingerprints: androidCertificates },
      });
    }
  }
  const apple = {
    appIDs: Object.keys(apps).map((id) => `${appleTeamId}.${id}`),
    components: APP_LINKS.map((path) => ({ '/': path })),
  };
  const files = {};
  if (appleTeamId) files['apple-app-site-association'] = { applinks: { details: [apple] } };
  if (android.length) files['assetlinks.json'] = android;
  return { missing, files };
}

/** Builds into `out`. Throws, and writes nothing, when a page to publish still has a gap. */
export function build({
  draft,
  out = join(HERE, 'dist'),
  config = JSON.parse(readFileSync(join(HERE, 'config.json'), 'utf8')),
  deleteAccount = DELETE_ACCOUNT,
  warn = (text) => console.warn(`WARNING: ${text}`),
}) {
  const layout = readFileSync(join(HERE, 'layout.html'), 'utf8');
  const pages = readdirSync(join(HERE, 'pages')).map((file) => {
    // A page starts with one comment that holds its title, description and scripts.
    const [, head, main] = readFileSync(join(HERE, 'pages', file), 'utf8').match(/^<!--([\s\S]*?)-->([\s\S]*)$/);
    const { title, description, script, hidden } = JSON.parse(head);
    const words = {
      title,
      description,
      path: file === 'index.html' ? '/' : `/${basename(file, '.html')}`,
      scripts: script ? "'self'" : "'none'",
      robots: hidden ? '<meta name="robots" content="noindex" />' : '',
      draft: draft ? DRAFT : '',
      main: main.trim() + (script ? `\n<script src="/${script}"></script>` : ''),
    };
    for (const [key, gap] of Object.entries(config.gaps)) words[key] = gapText(key, gap);
    for (const key of Object.keys(STORES)) words[`store-${key}`] = storeText(key, config.stores[key]);
    words['store-status'] = Object.values(config.stores).some(Boolean)
      ? 'Choose the store for your phone.'
      : 'The app is not in the stores yet.';

    const fill = (text) =>
      text.replace(/\{\{([\w-]+)\}\}/g, (_, key) => {
        if (!(key in words)) throw new Error(`${file}: nothing in config.json is called ${key}.`);
        return words[key];
      });
    // Twice: the page's own text has gaps too.
    return { file, html: fill(fill(layout)) };
  });

  const { files, missing } = linkFiles(config);
  if (!draft) {
    const left = Object.entries(config.gaps).filter(([, gap]) => !gap.value).map(([key]) => key);
    if (left.length) throw new Error(`Still to fill in config.json: ${left.join(', ')}.`);
    const form = readFileSync(join(deleteAccount, 'index.html'), 'utf8');
    if (!existsSync(join(deleteAccount, 'config.js')) || /YOUR-PROJECT|<mark>/.test(form)) {
      throw new Error('web/delete-account is not set up yet: see its README.md.');
    }
  }

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(HERE, 'static'), out, { recursive: true });
  for (const { file, html } of pages) writeFileSync(join(out, file), html);
  mkdirSync(join(out, '.well-known'));
  for (const [name, value] of Object.entries(files)) {
    writeFileSync(join(out, '.well-known', name), `${JSON.stringify(value, null, 2)}\n`);
  }
  // A draft leaves config.js out: with it, the page would delete real accounts.
  cpSync(deleteAccount, join(out, 'delete-account'), {
    recursive: true,
    filter: (from) => !NOT_PUBLISHED.test(basename(from)) && !(draft && basename(from) === 'config.js'),
  });
  if (draft) {
    const headers = join(out, '_headers');
    // Into the block that is there: Cloudflare keeps only the last of two blocks for the same path.
    writeFileSync(headers, readFileSync(headers, 'utf8').replace(/^\/\*$/m, '/*\n  X-Robots-Tag: noindex'));
  }
  // The pages can go live before the apps have these: Google's check of the sign-in needs them first.
  if (!draft) missing.forEach((text) => warn(text));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(`Built in ${build({ draft: process.argv.includes('--draft') })}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
