// Checks assets/analytics.js against Google's REAL gtag.js in a real browser (Playwright), with every request to Google
// Analytics' collect endpoint intercepted (nothing is sent to Google, and the site's own files come from this folder).
// It asserts what Google would receive: no hit at all from a page whose address carries a link code (token), no invite
// code or token anywhere in any hit, and the cleaned address (not the raw one) from every other page. Finding it was
// written for (launch review, 2026-11-29): Google's automatic page view sends the browser's raw address even with
// send_page_view off, so analytics.js now cleans the address bar itself before Google's tag loads.
//
// Not part of scripts/check.mjs (it needs a browser and, to load gtag.js, the internet). Run it by hand after changing
// assets/analytics.js:   node scripts/test-analytics-gtag.mjs
// Playwright is found in this folder's node_modules, or at the folder named in PLAYWRIGHT_DIR (a folder that has it).
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire((process.env.PLAYWRIGHT_DIR || root).replace(/[\\/]*$/, '/') + 'x.js');
const { chromium } = require('playwright');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const TOKEN = 'qa-token-placeholder-456';
const INVITE = 'qa-invite-placeholder-123';
const problems = [];
const expect = (ok, what) => { if (!ok) problems.push(what); };

async function visit(browser, address, referrer) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const hits = [];
  try {
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'briopost.com') {
        let p = join(root, decodeURIComponent(url.pathname));
        if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
        if (!existsSync(p)) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: MIME[extname(p)] || 'application/octet-stream', body: readFileSync(p) });
      }
      if (url.hostname === 'app.briopost.com') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"open":true}' });
      if (/(^|\.)googletagmanager\.com$/.test(url.hostname)) return route.continue();
      if (url.pathname.includes('/collect') && /google|doubleclick/.test(url.hostname)) {
        hits.push(url);
        const post = route.request().postData();
        if (post) hits.push(new URL('https://x.invalid/?' + post.split('\n')[0]));
        return route.fulfill({ status: 204, body: '' });
      }
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(address, { waitUntil: 'load', referer: referrer });
    await page.waitForTimeout(5000);
    const tagLoaded = await page.evaluate(() => !!document.querySelector('script[src*="googletagmanager.com/gtag/js"]'));
    return { hits, tagLoaded };
  } finally { await context.close(); }
}

const browser = await chromium.launch();
try {
  // Personal-link pages: Google Analytics must not run at all.
  for (const address of [
    'https://briopost.com/waitlist/confirm/?token=' + TOKEN,
    'https://briopost.com/waitlist/unsubscribe/?token=' + TOKEN,
  ]) {
    const r = await visit(browser, address);
    expect(!r.tagLoaded && r.hits.length === 0, 'Google Analytics ran on ' + address + ' (gtag.js loaded: ' + r.tagLoaded + ', hits: ' + r.hits.length + ')');
  }
  // A beta tester's personal link: assets/waitlist.js takes the invite out of the address bar before analytics.js looks, so
  // Google may count the visit, but the invite code must be in no hit at all.
  {
    const r = await visit(browser, 'https://briopost.com/?ref=beta-testers&invite=' + INVITE);
    expect(!r.hits.some((u) => u.href.includes(INVITE)), 'the invite code reached Google Analytics');
  }
  // An ordinary link with an unknown field and a fragment: every hit carries the cleaned address.
  const raw = 'https://briopost.com/features/?ref=newsletter&foo=secret-ish#faq';
  const r = await visit(browser, raw);
  expect(r.tagLoaded, 'gtag.js did not load on an ordinary page');
  const views = r.hits.filter((u) => u.searchParams.get('en') === 'page_view');
  expect(views.length === 1, 'expected exactly one page_view hit, got ' + views.length + ' (an extra one counts every visit twice)');
  for (const u of r.hits) {
    const dl = u.searchParams.get('dl');
    if (dl === null) continue;
    expect(!/foo=|secret-ish|#/.test(dl), 'a hit sent the raw address to Google: ' + dl);
    expect(new URL(dl).searchParams.get('ref') === 'newsletter', 'the cleaned address lost ref: ' + dl);
  }
  console.log('page_view hits seen by the intercepted collect endpoint:', views.map((u) => u.searchParams.get('dl')));
} finally { await browser.close(); }

if (problems.length) {
  console.error('Real gtag.js test failed:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
console.log('Real gtag.js test passed (no Google Analytics on personal-link pages; only the cleaned address elsewhere).');
