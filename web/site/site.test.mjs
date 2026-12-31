// node --test web/site/site.test.mjs
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { build } from './build.mjs';

const { deviceOf } = createRequire(import.meta.url)('./static/get.js');
const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const base = mkdtempSync(join(tmpdir(), 'commotion-site-'));
after(() => rmSync(base, { recursive: true, force: true }));

const site = build({ draft: true, out: join(base, 'draft') });
const read = (file) => readFileSync(join(site, file), 'utf8');
const pages = readdirSync(site).filter((file) => file.endsWith('.html'));
const attributes = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);
/** What a person can read or hear: the text, and the words in attributes. */
const copyOf = (html) =>
  [
    html.replace(/<!doctype html>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' '),
    ...attributes(html, 'alt'),
    ...attributes(html, 'aria-label'),
    ...attributes(html, 'content'),
  ].join('\n');

/** The file Cloudflare Pages serves for a path: /privacy is privacy.html, /folder/ its index.html. */
function served(path) {
  const found = [path, `${path}.html`, join(path, 'index.html')].map((p) => join(site, p));
  return found.find((file) => existsSync(file) && statSync(file).isFile());
}

test('the pages the stores ask for are there', () => {
  assert.deepEqual(pages.sort(), ['404.html', 'child-safety.html', 'f.html', 'get.html', 'i.html', 'index.html', 'l.html', 'privacy.html', 'terms.html']);
  assert.ok(served('/delete-account/'));
});

test('every link and file resolves', () => {
  for (const page of pages) {
    const html = read(page);
    for (const link of [...attributes(html, 'href'), ...attributes(html, 'src')]) {
      if (/^(https:|mailto:)/.test(link)) continue;
      const [path, id] = link.split('#');
      const file = path ? served(path) : join(site, page);
      assert.ok(file, `${page}: ${link} leads nowhere`);
      if (id) assert.ok(attributes(readFileSync(file, 'utf8'), 'id').includes(id), `${page}: no ${link}`);
    }
  }
  for (const [, url] of read('style.css').matchAll(/url\('([^']+)'\)/g)) assert.ok(served(url), url);
});

test('no em dash, exclamation mark or emoji in the copy', () => {
  for (const page of pages) {
    const found = copyOf(read(page)).match(/.{0,40}(?:[\u2014!]|\p{Extended_Pictographic}).{0,20}/u);
    assert.equal(found, null, `${page}: ${found?.[0]}`);
  }
  assert.doesNotMatch(read('get.js').match(/`Opening[^`]*`/)[0], /[\u2014!]/);
});

test('no word for what the launch app does not have', () => {
  for (const page of pages) {
    const found = copyOf(read(page)).match(/.{0,40}\b(Caffe|XP|seasons?|challenges?|leaderboard|partner caf\u00e9s?|one-time cards?)\b.{0,20}/i);
    assert.equal(found, null, `${page}: ${found?.[0]}`);
  }
});

test('nothing is loaded from elsewhere and nothing runs inline', () => {
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /http-equiv="Content-Security-Policy"\s+content="default-src 'none'; script-src '(none|self)'; /);
    assert.equal(/script-src 'self'/.test(html), page === 'get.html', page);
    assert.doesNotMatch(html, /\sstyle=|<style|\son\w+=|<script(?![^>]*\ssrc=)|<iframe|<form/);
    for (const src of attributes(html, 'src')) assert.match(src, /^\/[^/]/, `${page}: ${src}`);
  }
  assert.doesNotMatch(read('style.css'), /https?:|@import|gradient/);
});

test('a draft says so, shows every gap and stays out of search', () => {
  const all = pages.map(read).join('\n');
  for (const page of pages) assert.match(read(page), /class="draft"/);
  for (const [key, gap] of Object.entries(config.gaps)) {
    if (!gap.value) assert.ok(all.includes(`TO FILL: ${gap.what}`), `no page uses ${key}`);
  }
  assert.doesNotMatch(all, /\{\{/);
  assert.match(read('_headers'), /^\/\*\r?\n  X-Robots-Tag: noindex\r?\n  Content-Security-Policy: /m);
  // Two blocks for one path: Cloudflare would drop the first, and the security headers with it.
  const paths = read('_headers').split(/\r?\n/).filter((line) => line.startsWith('/'));
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(!existsSync(join(site, 'delete-account', 'config.js')));
  assert.ok(!existsSync(join(site, 'delete-account', 'logic.test.js')));
});

test('publishing refuses a gap or a deletion page that is not set up', () => {
  const live = 'app.thecommotion';
  const certificate = Array(32).fill('AB').join(':');
  const apps = { ...config.apps, [live]: { live: true, androidCertificates: [certificate] } };
  const filled = { ...config, appleTeamId: 'ABCDE12345', apps, gaps: Object.fromEntries(Object.entries(config.gaps).map(([k, g]) => [k, { ...g, value: 'x' }])) };
  const oneLeft = { ...filled, gaps: { ...filled.gaps, email: { ...filled.gaps.email, value: '' } } };
  const out = join(base, 'live');
  const deleteAccount = join(base, 'delete-account');
  mkdirSync(deleteAccount);
  writeFileSync(join(deleteAccount, 'index.html'), 'https://YOUR-PROJECT.supabase.co');
  assert.throws(() => build({ out, deleteAccount, config: oneLeft }), /Still to fill in config.json: email\./);
  assert.throws(() => build({ out, deleteAccount, config: { ...filled, appleTeamId: 'abc' } }), /10 capital letters/);
  assert.throws(() => build({ out, deleteAccount, config: filled }), /not set up/);
  assert.ok(!existsSync(out));

  writeFileSync(join(deleteAccount, 'index.html'), 'ready');
  writeFileSync(join(deleteAccount, 'config.js'), '');
  const warnings = [];
  const warn = (text) => warnings.push(text);
  build({ out, deleteAccount, warn, config: filled });
  assert.deepEqual(warnings, []);
  const home = readFileSync(join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(home, /TO FILL|class="draft"/);
  assert.ok(existsSync(join(out, 'delete-account', 'config.js')));
  assert.doesNotMatch(readFileSync(join(out, '_headers'), 'utf8'), /noindex/);

  // The staging app has no certificate here: Apple's file names it, Android's leaves it out.
  const wellKnown = (name) => JSON.parse(readFileSync(join(out, '.well-known', name), 'utf8'));
  const [{ appIDs, components }] = wellKnown('apple-app-site-association').applinks.details;
  assert.deepEqual(appIDs, ['ABCDE12345.app.thecommotion', 'ABCDE12345.app.thecommotion.staging']);
  assert.deepEqual(components.map((c) => c['/']), ['/f/?*', '/l/?*', '/i/?*']);
  const statements = wellKnown('assetlinks.json');
  assert.deepEqual(statements.map((s) => s.target.package_name), [live]);
  assert.deepEqual(statements[0].target.sha256_cert_fingerprints, [certificate]);
});

test('without the team id or the certificate the pages still go live, with a warning', () => {
  const gaps = Object.fromEntries(Object.entries(config.gaps).map(([k, g]) => [k, { ...g, value: 'x' }]));
  const out = join(base, 'early');
  const deleteAccount = join(base, 'delete-account-early');
  mkdirSync(deleteAccount);
  writeFileSync(join(deleteAccount, 'index.html'), 'ready');
  writeFileSync(join(deleteAccount, 'config.js'), '');
  const certificates = (list) => ({ 'app.thecommotion': { live: true, androidCertificates: list } });
  const run = (appleTeamId, apps) => {
    const warnings = [];
    build({ out, deleteAccount, warn: (text) => warnings.push(text), config: { ...config, gaps, appleTeamId, apps } });
    assert.ok(existsSync(join(out, 'privacy.html')));
    return { warnings, files: readdirSync(join(out, '.well-known')).sort() };
  };
  const certificate = Array(32).fill('AB').join(':');

  const noTeam = run('', certificates([certificate]));
  assert.deepEqual(noTeam.files, ['assetlinks.json']);
  assert.equal(noTeam.warnings.length, 1);
  assert.match(noTeam.warnings[0], /^appleTeamId is empty/);

  const noCertificate = run('ABCDE12345', certificates([]));
  assert.deepEqual(noCertificate.files, ['apple-app-site-association']);
  assert.equal(noCertificate.warnings.length, 1);
  assert.match(noCertificate.warnings[0], /^androidCertificates of app\.thecommotion is empty/);

  const neither = run('', certificates([]));
  assert.deepEqual(neither.files, []);
  assert.equal(neither.warnings.length, 2);
});

test('a link with a code shows its page, which has no script and so cannot read or send the code', () => {
  const rules = read('_redirects').split('\n').filter((line) => line && !line.startsWith('#'));
  assert.deepEqual(rules, ['f', 'l', 'i'].map((kind) => `/${kind}/* /${kind} 200`));
  for (const kind of ['f', 'l', 'i']) {
    const html = read(`${kind}.html`);
    assert.match(html, /script-src 'none'/);
    assert.doesNotMatch(html, /<script/);
    assert.match(html, /name="referrer" content="no-referrer"/);
    assert.match(html, /name="robots" content="noindex"/);
    assert.doesNotMatch(copyOf(html), /valid|expired|wrong/i);
  }
});

test('the store page links to a store only when it has an address there', () => {
  assert.equal(read('get.html').includes('<a class="button" data-store'), Boolean(config.stores.ios || config.stores.android));
  const out = join(base, 'stores');
  const withStores = (ios) => ({ ...config, stores: { ios, android: 'https://play.google.com/store/apps/details?id=app.thecommotion' } });
  build({ draft: true, out, config: withStores('https://apps.apple.com/app/id1') });
  const get = readFileSync(join(out, 'get.html'), 'utf8');
  assert.match(get, /data-store="ios" href="https:\/\/apps\.apple\.com\/app\/id1"/);
  assert.match(get, /data-store="android" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=app\.thecommotion"/);
  assert.throws(() => build({ draft: true, out, config: withStores('https://example.com/app') }), /not an address of App Store/);
});

test('which phone opens the store page', () => {
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 15; SM-A155F) Chrome/143.0 Mobile Safari/537.36', 5), 'android');
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) Mobile/15E148', 5), 'ios');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5), 'ios');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0), 'computer');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0 Safari/537.36', 10), 'computer');
});
