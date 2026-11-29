// Runs assets/analytics.js and assets/waitlist.js in an isolated Node VM with a fake page and checks that private
// query fields never reach Google Analytics, and that the beta tester invite code leaves the address bar.
// Run by scripts/check.mjs; exits 1 on a failure. Nothing here makes a network request.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
// While the Measurement ID is empty the file does nothing; test it as if one were set.
const analytics = readFileSync(join(root, 'assets', 'analytics.js'), 'utf8').replace('const GA_MEASUREMENT_ID = "";', 'const GA_MEASUREMENT_ID = "G-TEST1234";');
const waitlist = readFileSync(join(root, 'assets', 'waitlist.js'), 'utf8');
const INVITE = 'qa-invite-placeholder-123';
const TOKEN = 'qa-token-placeholder-456';
const EMAIL = 'someone@example.com';
const problems = [];
const expect = (ok, what) => { if (!ok) problems.push(what); };

function runAnalytics(page, referrer = '', nav = {}) {
  const all = [];
  const tags = [];
  const masked = [];
  const listeners = {};
  const window = { addEventListener() {}, removeEventListener() {}, requestIdleCallback: fn => fn() };
  const document = {
    referrer,
    readyState: 'complete',
    createElement: () => ({ setAttribute(k, v) { this[k] = v; } }),
    head: { appendChild: s => { all.push(s.src); tags.push(s); } },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    querySelectorAll: sel => [{ setAttribute: (k, v) => masked.push([sel, k, v]) }],
    body: { hasAttribute: () => false },
  };
  const ctx = vm.createContext({ URL, URLSearchParams, location: new URL(page), document, window, navigator: nav });
  vm.runInContext(analytics, ctx, { timeout: 1500, filename: 'analytics.js' });
  const appended = all.filter(src => src.includes('googletagmanager.com'));
  const clarityTags = all.filter(src => src.includes('clarity.ms'));
  const clarityQueue = ((window.clarity && window.clarity.q) || []).map(a => Array.from(a));
  const ahrefsTags = tags.filter(t => String(t.src).includes('analytics.ahrefs.com'));
  const metaTags = all.filter(src => String(src).includes('connect.facebook.net'));
  const linkedinTags = all.filter(src => String(src).includes('snap.licdn.com'));
  const metaQueue = ((window.fbq && window.fbq.queue) || []).map(a => Array.from(a));
  const fire = (type, detail) => (listeners[type] || []).forEach(fn => fn({ detail }));
  return { dataLayer: (window.dataLayer || []).map(a => Array.from(a)), appended, clarityTags, clarityQueue, masked, ahrefsTags, metaTags, linkedinTags, metaQueue, fire, window };
}
function addresses(dataLayer) {
  const out = [];
  for (const entry of dataLayer) {
    const obj = entry[0] === 'set' ? entry[1] : entry[0] === 'config' ? entry[2] : null;
    if (obj) out.push({ command: entry[0], page_location: obj.page_location, page_referrer: obj.page_referrer });
  }
  return out;
}

// 1. A beta tester link with an invite, a token, an email and an unknown field.
{
  const page = 'https://briopost.com/?ref=beta-testers&invite=' + INVITE + '&token=' + TOKEN + '&email=' + encodeURIComponent(EMAIL) + '&foo=bar#waitlist';
  const ref = 'https://briopost.com/how-to-make-a-linkedin-carousel/?invite=' + INVITE + '&utm_source=x';
  const { dataLayer, appended } = runAnalytics(page, ref);
  const all = JSON.stringify(dataLayer);
  const list = addresses(dataLayer);
  expect(appended.length === 1, 'tracker script not added');
  expect(list.some(a => a.command === 'set') && list.some(a => a.command === 'config'), 'page_location must be set with both gtag set and config');
  for (const a of list) {
    expect(typeof a.page_location === 'string' && a.page_location, a.command + ': page_location is not set explicitly');
    const u = new URL(a.page_location);
    for (const k of ['invite', 'token', 'email', 'foo']) expect(!u.searchParams.has(k), a.command + ': page_location keeps ' + k);
    expect(!u.hash, a.command + ': page_location keeps the #fragment');
    expect(u.searchParams.get('ref') === 'beta-testers', a.command + ': page_location lost ref');
    expect(u.searchParams.get('utm_source') === 'beta-testers' && u.searchParams.get('utm_medium') === 'referral', a.command + ': ?ref= is not counted as the source');
    expect(a.page_referrer && !new URL(a.page_referrer).searchParams.has('invite'), a.command + ': page_referrer missing or keeps invite');
  }
  for (const secret of [INVITE, TOKEN, EMAIL, encodeURIComponent(EMAIL), 'invite', 'token']) expect(!all.includes(secret), 'Google Analytics data contains ' + secret);
}

// 1b. Every Google Analytics feature is on (owner decision 2026-11-29): all four consent types granted before the
// configuration, Google signals and ad personalization on, and a browser sending Global Privacy Control or Do Not Track
// gets every tracker all the same.
{
  const nav = { globalPrivacyControl: true, doNotTrack: '1' };
  const r = runAnalytics('https://briopost.com/', '', nav);
  const consentAt = r.dataLayer.findIndex(a => a[0] === 'consent');
  const configAt = r.dataLayer.findIndex(a => a[0] === 'config');
  const consent = r.dataLayer[consentAt];
  expect(consent && consent[1] === 'default' && ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'].every(k => consent[2][k] === 'granted'), 'Google Analytics consent default is not granted for all four types');
  expect(consent && !('region' in consent[2]), 'Google Analytics consent default must not be limited to a region');
  expect(consentAt >= 0 && consentAt < configAt, 'consent default must come before the configuration');
  const cfg = r.dataLayer[configAt];
  expect(cfg && cfg[2].allow_google_signals === true && cfg[2].allow_ad_personalization_signals === true, 'Google signals and ad personalization must be on');
  expect(r.appended.length === 1 && r.clarityTags.length === 1 && r.ahrefsTags.length === 1 && r.metaTags.length === 1 && r.linkedinTags.length === 1, 'a tracker did not load for a browser sending Global Privacy Control');
}

// 2. Campaign links keep every approved attribution field.
{
  const fields = { utm_source: 'news', utm_medium: 'email', utm_campaign: 'launch', utm_term: 'carousel', utm_content: 'top', utm_id: '7', gclid: 'g1', gbraid: 'g2', wbraid: 'g3', ref: 'friend' };
  const page = 'https://briopost.com/linkedin-carousel-maker/?' + new URLSearchParams(fields) + '&invite=' + INVITE + '&token=' + TOKEN;
  const { dataLayer } = runAnalytics(page);
  for (const a of addresses(dataLayer)) {
    const u = new URL(a.page_location);
    for (const [k, v] of Object.entries(fields)) expect(u.searchParams.get(k) === v, a.command + ': lost ' + k);
    expect(!u.searchParams.has('invite') && !u.searchParams.has('token'), a.command + ': private field kept with utm tags');
    expect(a.page_referrer === undefined, a.command + ': page_referrer set without a referrer');
  }
  expect(!JSON.stringify(dataLayer).includes(INVITE), 'invite leaks with utm tags');
}

// 3. waitlist.js takes the invite out of the address bar, keeps it for a refresh, and only on a tester link.
function runWaitlist(page, storage) {
  const replaced = [];
  const loc = new URL(page);
  const history = { state: null, replaceState(_s, _t, url) { replaced.push(url); const n = new URL(url, loc.href); loc.search = n.search; loc.hash = n.hash; } };
  const sessionStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
  const document = { getElementById: () => null, querySelector: () => null, dispatchEvent() {} };
  const fetch = () => { throw new Error('waitlist.js must not call the network without a form'); };
  const ctx = vm.createContext({ URL, URLSearchParams, location: loc, document, window: { history }, history, sessionStorage, fetch, setTimeout, clearTimeout });
  vm.runInContext(waitlist, ctx, { timeout: 1500, filename: 'waitlist.js' });
  return { replaced, href: loc.href };
}
{
  const storage = {};
  const first = runWaitlist('https://briopost.com/?ref=beta-testers&invite=' + INVITE + '#waitlist', storage);
  expect(first.replaced.length === 1 && !first.href.includes(INVITE), 'waitlist.js leaves the invite in the address bar');
  expect(first.href === 'https://briopost.com/?ref=beta-testers#waitlist', 'waitlist.js changed more than the invite: ' + first.href);
  expect(storage['bp-invite'] === INVITE, 'waitlist.js did not keep the invite for a refresh');
  const again = runWaitlist(first.href, storage);
  expect(again.replaced.length === 0, 'waitlist.js rewrote an address without an invite');
}

// 4. Microsoft Clarity: the live site only, never on a page with a private field in its address or referrer, storage
// granted before the tag, and every form, text box, tool and the home page sample masked.
{
  const ok = runAnalytics('https://briopost.com/linkedin-carousel-maker/?utm_source=news');
  expect(ok.clarityTags.length === 1 && ok.clarityTags[0] === 'https://www.clarity.ms/tag/zlbyvgonjx', 'Clarity tag not added once on a normal page: ' + JSON.stringify(ok.clarityTags));
  expect(ok.clarityQueue.length >= 1 && ok.clarityQueue[0][0] === 'consentv2', 'Clarity consentv2 is not the first call');
  const sel = ok.masked.map(m => m[0]).join(' ');
  for (const part of ['form', 'input', 'textarea', '.tool', '#preview']) expect(sel.includes(part), 'Clarity does not mask ' + part);
  expect(ok.masked.every(m => m[1] === 'data-clarity-mask' && m[2] === 'true'), 'Clarity mask attribute wrong');
  const blocked = [
    ['https://briopost.com/waitlist/confirm/?token=' + TOKEN, ''],
    ['https://briopost.com/?ref=beta-testers&invite=' + INVITE, ''],
    ['https://briopost.com/?email=' + encodeURIComponent(EMAIL), ''],
    ['https://briopost.com/waitlist/#token=' + TOKEN, ''],
    ['https://briopost.com/features/', 'https://briopost.com/?invite=' + INVITE],
    ['https://briopost.com/features/', 'https://briopost.com/waitlist/?token=' + TOKEN],
    ['https://example.com/', ''],
    ['https://briopost.com.evil.test/', ''],
  ];
  for (const [page, ref] of blocked) {
    const r = runAnalytics(page, ref);
    expect(r.clarityTags.length === 0 && r.clarityQueue.length === 0, 'Clarity loaded on ' + page + (ref ? ' (referrer ' + ref + ')' : ''));
  }
}

// 5. Ahrefs Web Analytics, the Meta Pixel and the LinkedIn Insight Tag: the live site only, never on a page with a private
// field in its address or referrer, Meta's automatic set-up off before init, and a sign-up sends the event name only.
{
  const ok = runAnalytics('https://briopost.com/linkedin-carousel-maker/?utm_source=news');
  expect(ok.ahrefsTags.length === 1 && ok.ahrefsTags[0]['data-key'] === 'cykL+HN4kul55+9v04w7AA', 'Ahrefs tag not added once with its key');
  expect(ok.metaTags.length === 1, 'Meta Pixel script not added once');
  expect(ok.window._linkedin_partner_id === '10483900' && ok.window._linkedin_data_partner_ids.includes('10483900'), 'LinkedIn partner ID not set');
  expect(ok.linkedinTags.length === 1, 'LinkedIn Insight Tag script not added once');
  const q = ok.metaQueue.map(a => a.slice(0, 2).join(':'));
  expect(q[0] === 'set:autoConfig' && ok.metaQueue[0][2] === false, 'Meta autoConfig is not switched off first: ' + JSON.stringify(q));
  expect(q.indexOf('init:1479627704313393') > 0 && q.indexOf('track:PageView') > q.indexOf('init:1479627704313393'), 'Meta init/PageView order wrong: ' + JSON.stringify(q));
  expect(ok.metaQueue.every(a => a[0] !== 'init' || a.length === 2), 'Meta init must not carry customer details');
  ok.fire('briopost:waitlist', { action: 'joined', status: 'check_email', form: 'hw-form', email: EMAIL, name: 'Sam' });
  ok.fire('briopost:waitlist', { action: 'error', reason: 'x' });
  const after = ok.window.fbq.queue.map(a => Array.from(a));
  expect(after.filter(a => a[0] === 'track' && a[1] === 'Lead').length === 1, 'sign-up does not send exactly one Meta Lead');
  expect(!JSON.stringify(after).includes(EMAIL) && !JSON.stringify(after).includes('Sam'), 'Meta receives form details');
  const blocked = [
    ['https://briopost.com/waitlist/confirm/?token=' + TOKEN, ''],
    ['https://briopost.com/?ref=beta-testers&invite=' + INVITE, ''],
    ['https://briopost.com/?email=' + encodeURIComponent(EMAIL), ''],
    ['https://briopost.com/waitlist/#token=' + TOKEN, ''],
    ['https://briopost.com/features/', 'https://briopost.com/?invite=' + INVITE],
    ['https://example.com/', ''],
    ['https://briopost.com.evil.test/', ''],
  ];
  for (const [page, ref] of blocked) {
    const r = runAnalytics(page, ref);
    expect(r.ahrefsTags.length === 0 && r.metaTags.length === 0 && r.linkedinTags.length === 0 && !r.window.fbq && !r.window._linkedin_partner_id,
      'Ahrefs, Meta or LinkedIn loaded on ' + page + (ref ? ' (referrer ' + ref + ')' : ''));
  }
}

// 6. No cookie or consent banner, ever, on briopost.com (owner decision 2026-11-29): no page or script may add one or
// hold the trackers back behind a consent prompt.
{
  const { readdirSync, statSync } = await import('node:fs');
  const BANNER = /cookie-?banner|consent-?banner|cookieconsent|cookiebot|onetrust|osano|termly|iubenda|klaro|tarteaucitron|cmp\.js|__tcfapi|gdpr-?banner|accept all cookies/i;
  const skip = new Set(['.git', 'node_modules', 'legal', 'film']);
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(html|js|mjs|css)$/.test(name) && !full.endsWith(join('scripts', 'test-analytics-privacy.mjs'))) files.push(full);
    }
  })(root);
  for (const f of files) {
    const m = readFileSync(f, 'utf8').match(BANNER);
    expect(!m, 'consent banner found in ' + f.slice(root.length + 1) + ': ' + (m && m[0]));
  }
}

if (problems.length) {
  console.error('Analytics privacy test failed:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
console.log('Analytics privacy test passed (invite, token, email and unknown fields never reach Google Analytics; Clarity skips private pages and masks every form, text box and tool; Ahrefs, Meta and LinkedIn skip private pages and Meta gets no form details; no consent banner anywhere).');
