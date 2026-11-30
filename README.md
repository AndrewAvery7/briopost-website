# Briopost website

Public announcement website for [Briopost](https://briopost.com), hosted on GitHub Pages.

Static HTML, CSS and JavaScript. The interactive examples are scripted demonstrations and do not submit information or publish posts.

Run `node scripts/build-pages.mjs` after changing a page or a partial (see "Pages and shared parts"), then `node scripts/check.mjs` to check whether the shared parts are up to date and to check local asset references, JavaScript syntax, and the search and analytics rules below (titles, descriptions, canonical addresses, link-preview tags, structured data, the sitemap and the analytics line). It prints warnings for the four legal pages until their generator emits the newer head tags.

## Link card

When briopost.com is shared in a text, post or chat, apps show `assets/briopost-share-card.png` (1200 x 630, set in the `og:` and `twitter:` tags of every page). Since 2026-11-20 it is the same card as the studio sites (the owner-approved card with the large logo): it is made in the app repo by `node scripts/og/render.mjs` (`public/briopost-og.png`); copy that file here when it changes, under a new name if apps should drop their saved previews. `scripts/link-card.html` and `python scripts/render-link-card.py` still draw `assets/apple-touch-icon.png` and the `icon-*.png` files, but the card they draw (`assets/briopost-link-card.png`, no longer used) is the older "Coming soon" design: do not use it.

## Logo

Every page header uses `assets/briopost-lockup.svg`, the brand kit's horizontal dark lockup (`docs/brand/kit/logo/briopost-lockup-horizontal-dark.svg`, with the ™ built in). Never retype the wordmark in HTML.

## Pages and shared parts

Every hand-written page shares one header, one footer and one stylesheet. The four legal pages (`privacy/`, `terms/`, `email-policy/`, `contact/`) are written by the generator in the studio repo, keep `assets/style.css`, and are left alone.

- `assets/site.css`: the site's styles (tokens from `DESIGN-SYSTEM.md`, phone first), loaded after `assets/brand-tokens.css`. It also styles the simple pages (`.action-card`, `.doc`) and the older class names `waitlist.js` and `/beta/` use (`.button`, `.panel`, `.notice`).
- `assets/site.js`: the phone menu (loaded by the footer partial, so every page has it).
- `partials/header.html`: skip link, logo, menu (Features, Templates, How it works, FAQ, Free tools) and the "Become a beta tester" button. It adds the `js` class to `<html>`; without JavaScript, `html:not(.js)` rules apply and the menu simply wraps.
- `partials/footer.html`: the guide, tool and profession pages, the legal links, "Independent of LinkedIn..." and "© 2026 Briopost LLC · Post with brio.".
- `assets/sample/`: the interactive sample (`sample.js`, `sample.css`, `img/`, `playfair-latin.woff2`). Pictures load from `/assets/sample/img/`. `sample.js`'s `render()` also runs in Node.
- `assets/designs/`: real carousel covers and graphics from the studio (400 x 500 WebP; the four `kit-` pictures 420 x 526). Add more here when a page needs them.
- `assets/pages/`: page-specific styles and scripts (`guides.css` for guide pages, `tools.css` + `tools-extra.css` for the free tools, `brand.css` for `/linkedin-brand-kit/`, one script per tool).
- Wide screens: from 1600 px the content column grows (`--maxw` 1360 px, then 1480 px from 1840 px) so a 1920 px screen is not mostly margin; text keeps its own line length.

`node scripts/build-pages.mjs` fills these markers in every hand-written page, replacing whatever is between them:

| Marker pair | Filled with |
| --- | --- |
| `<!--HEADER-->` ... `<!--/HEADER-->` | `partials/header.html` |
| `<!--FOOTER-->` ... `<!--/FOOTER-->` | `partials/footer.html` |
| `<!--SAMPLE-->` ... `<!--/SAMPLE-->` | the sample as plain HTML, so it reads without JavaScript. Options go in the opening marker: `<!--SAMPLE topic="career" size="square" chart="line" brand="harbor" format="carousel"-->` (topics `sales`, `leadership`, `career`). |

`node scripts/build-pages.mjs --check` changes nothing and exits 1 if a page is out of date or a hand-written page has no HEADER/FOOTER markers. `node scripts/check.mjs` runs it first, so a stale page fails the check.

To add a page:

1. Create `<path>/index.html` with every link starting at `/`. In `<head>`: its own `<title>`, a 110-160 character description, canonical `https://briopost.com/<path>/`, Open Graph and Twitter tags, `theme-color`, `<link rel="stylesheet" href="/assets/brand-tokens.css">` then `<link rel="stylesheet" href="/assets/site.css">`, the line `<script src="/assets/analytics.js" defer></script>`, `<script src="/assets/visit.js" defer></script>`, the Cloudflare beacon tag (copy it from `index.html`), and JSON-LD with a BreadcrumbList.
2. In `<body>`: `<!--HEADER-->` and `<!--/HEADER-->` on two lines, then `<main id="main">` with exactly one `<h1>`, then `<!--FOOTER-->` and `<!--/FOOTER-->`. End the page at one action: a link to `/#waitlist` ("Become a beta tester"), or a compact form wired like the home page's (class `wl-form`, `data-api="https://app.briopost.com/api/waitlist"`, the hidden Website field, plus `<script src="/assets/waitlist.js" defer>`; note that `waitlist.js` knows only the `hw-` and `wl-` ids).
3. To show the sample: a `<div class="bp-demo" id="preview" data-img="/assets/sample/img/">` with the controls (see the home page) and `<div class="bp-output"><!--SAMPLE--><!--/SAMPLE--></div>`, plus `/assets/sample/sample.css` and `/assets/sample/sample.js`. Keep "Sample · Nothing is sent, generated or posted." next to it. Only one `#preview` per page (analytics reads clicks inside it).
4. Add the page to `sitemap.xml` (with `<lastmod>`) unless it is `noindex`.
5. Run `node scripts/build-pages.mjs`, then `node scripts/check.mjs`. Links in the header and footer to pages that are not built yet show as warnings until the page exists (the list is `PLANNED` in `scripts/check.mjs`).

## Home page stylesheet

Edit `assets/home.css` only. Site checkers flag any stylesheet over 15 kB as sent (Ahrefs, 2026-11-23; home.css is about 31 kB), so `node scripts/build-pages.mjs` writes compact copies of it, `assets/home.min-1.css`, `-2`, ... (comments and spare spaces removed, cut between rules into pieces of at most 14 kB compressed; `scripts/split-css.mjs`), and fills the `<!--HOMECSS-->` marker in `index.html` with their links. Each link carries a `?v=` tag made from the piece's content, so browsers and Cloudflare fetch new pieces as soon as home.css changes. `node scripts/check.mjs` fails if the pieces are out of date. Never edit a `home.min-N.css` file.

## Email addresses on pages

briopost.com runs Cloudflare's Email Address Obfuscation, which rewrites any address in page text or a `mailto:` link into a `/cdn-cgi/l/email-protection` link. Crawlers cannot follow it and report a broken link on every page (Ahrefs, 2026-11-23). So every address shown on a page goes between `<!--email_off-->` and `<!--/email_off-->` (Cloudflare leaves those alone), for example `<!--email_off--><a href="mailto:info@briopost.com">info@briopost.com</a><!--/email_off-->`. `node scripts/check.mjs` fails on any address outside them. The legal generator in the studio repo wraps the legal pages' text the same way.

## Page list and what is deliberately not built

Search pages (one search each, how-to first, Briopost second, ending at the beta tester action): the carousel maker, templates, how to make a carousel, carousel size, post generator, content calendar, post approval, how to choose a carousel tool, LinkedIn polls, graphics, post formatting, personal branding, how to post a PDF carousel, brand kit, and three input pages (PDF, blog post or link, notes to carousel; each input was checked in the studio code for beta testers on 2026-11-17). Four "Made for" pages and four free tools (post formatter, carousel size checker, hook preview, slide planner). LinkedIn's own limits (post length, poll rules, document size and pages) appear only as quotes or close paraphrases of LinkedIn Help, with the link and the date they were checked.

Comparison pages (added 2026-11-25 on the owner's instruction to do all the SEO work): `/best-linkedin-carousel-makers/`, `/briopost-vs-canva/`, `/taplio-alternative/`, `/aicarousels-alternative/`, `/contentdrips-alternative/` (shared styles `assets/pages/compare.css`). Rules: every competitor fact comes from that competitor's own pages, listed under Sources with the date checked; "Not listed" when it can't be verified; fair "pick them if" sections; Briopost is named as our pick (owner's instruction 2026-11-25) with a disclosure, an "Our pick"/"Our verdict" box whose every claim is checkable against the table, and a plain line on when the competitor fits better; no logos; a trademark and no-affiliation line. Re-check prices every few months and update the dates. Also added: `/linkedin-hook-examples/`, `/linkedin-post-ideas/`, `/linkedin-content-calendar-template/` (downloads in `assets/downloads/`).

Not built on purpose: data reports (Briopost has no public, sourced data yet; build them only from real data with sources), pages for Company Page posting or live LinkedIn statistics (both wait on LinkedIn).

## Interactive home page

- The sample (`assets/sample/sample.js`) sits on the first screen: three sample topics, three brand kits, the four format tabs, the slide size switch, chart kinds and a box where visitors type their own thought ("Shape it"). Nothing is sent, generated or posted, and the page says so; analytics records only which control was used, never the words.
- `assets/home.js`: the "Give my OK" card (the one springy moment), the "Plan the month" calendar (posts below the screen start as dashed outlines that still show their words, then fill in one by one), and the cost moment. No section is ever hidden waiting for a script, there is no scroll-jacking, and reduced motion turns movement off. The page reads completely without JavaScript.
- `<!-- PROOF SLOT -->` in `index.html` marks where real, permitted beta tester posts would go. It stays empty until there are some.

## Film production

The home page film (section `.film`, `<video id="briopost-film">`) plays `assets/film/`: `briopost-film-1080.mp4` (desktop, about 45 MB), `briopost-film-720.mp4` (phones up to 700 px wide, about 25 MB), the cover `briopost-film-poster-1600.webp` / `-800.webp` (the opening logo slide). The film has no captions track (the player offers no captions option). Both MP4s are H.264 with the index at the front (`+faststart`), so they start playing before they finish downloading; The player has ONE file, never two `<source>` elements: a one-line script right after the `<video>` sets `src` to the 720p file on screens up to 700 px wide and the 1080p file elsewhere (a `<noscript>` link covers no-JavaScript visitors). `preload="metadata"` fetches only the length and first frame (about 0.1 MB), so one tap starts it. Tested on an iPhone on 2026-11-25 (`/film-test/`, since deleted): with two `<source>` files the iPhone (Safari and Chrome) played the sound over a frozen picture or needed two taps; with one file it started on the first tap with the picture moving, both with and without `preload="metadata"`. Never restart the film from script when it pauses. Cloudflare and browsers keep CSS and JavaScript for up to 4 hours, so `index.html` loads `combined.js` with a `?v=` tag: change the tag whenever it changes, or visitors can get the new page with the old file for a few hours. `home.css` needs no tag by hand: see "Home page stylesheet". The film files keep their names, so the poster and both MP4 links carry their own `?v=` tag too: change it whenever the film is re-rendered. `assets/analytics.js` records `video_start`, `video_progress` (50%) and `video_complete`, nothing about the visitor.

The master (2:35 since 2026-11-25, when the first 1.4 seconds of the silent logo opening were cut, so viewers who already saw the logo on the cover reach the message sooner; 1920x1080, 24 fps; archive file `Briopost-One-Thought-v6.mp4`), the editable Remotion project, the real product captures, the AI footage and the narration and music are archived outside this repo (see the archive README in `OneDrive\Videos\Briopost film archive\`). To change the film: edit and render the master there, then re-encode the two web files with the commands in that README and replace the files here.

## Film page for sharing

`/film/` shows the film in a dark band that fills the screen, between the site's usual header (with Become a beta tester) and footer, so a visitor from a texted link is never at a dead end (`BARE` in `scripts/build-pages.mjs` is now empty). It is the address to text or share: its link card is the usual `briopost-share-card.png` with the title "Watch the Briopost film". It is `noindex` and not in the sitemap. `assets/pages/film.js` tries to start the film with the sound on; browsers that refuse sound without a tap (iPhones and most phones) get one "Play with sound" button instead. The player keeps the id `briopost-film`, so analytics counts it like the home page film. When the film's `?v=` tag changes, change it here too.

## Beta tester guide

`/beta/` (noindex, not in the sitemap): sign-in steps, five things to try (ticks kept in the visitor's browser only, `assets/beta.js`), how to send feedback (info@briopost.com) and short answers that match Terms section 17. The tester sign-up messages in `assets/waitlist.js` link to it, and so does the test-account email in the app.

## Fonts

Inter and Bricolage Grotesque are self-hosted (`assets/inter-var.woff2`, `assets/bricolage-var.woff2`, SIL Open Font License). Outside requests: the waitlist API, the Cloudflare Web Analytics beacon, Google Analytics once its ID is set, and Microsoft Clarity (both below). `scripts/build-fonts.py` rebuilds them from the google/fonts repository, keeping Latin characters and only the OpenType features browsers apply by default plus `tnum`/`lnum` (98 KB for both).

## Waitlist

Visitors read "beta tester" wording everywhere ("Become a beta tester", "Free beta, by invitation."); the ids (`hw-*`, `wl-*`), the `/waitlist/...` addresses, the event names and the API keep the older name. The two home page forms (`hw-form` in the hero, `wl-form` with the optional role in `#waitlist`), `/waitlist/confirm/` and `/waitlist/unsubscribe/` call the waitlist API at `https://app.briopost.com/api/waitlist` (set in each page's `data-api` attribute; code in `assets/waitlist.js`). Until `GET /status` answers `open: true`, the form stays disabled and shows "Sign-ups open shortly."

A beta tester's personal link (`/?ref=beta-testers&invite=<code>`) carries a single-use code. `waitlist.js` reads it, keeps it in the tab's sessionStorage (`bp-invite`) and removes it from the address bar with `history.replaceState`, so a refresh still works (the `ref` stays in the address) while the code is not left in the address, history or what later scripts read. It is sent only with the sign-up itself and forgotten once the sign-up succeeds.

## Button wording test

Since 2026-11-30 (UX audit, finding 8) the sign-up buttons in the shared header and on the home page (hero, Plans, the design pop-up and the form's own button) test two wordings: A "Become a beta tester" and B "Get my free beta account". The first script in `partials/header.html` picks one at random per browser, keeps it in localStorage (`bp-cta`, falls back to a fresh pick when storage is blocked) and sets `data-cta="a"` or `"b"` on `<html>`; the `<style>` line under it shows only that wording (each button holds `<span class="cta-a">` and `<span class="cta-b">`). The style is inline so it always ships with the page; never move it to a cached stylesheet, or both wordings show side by side while the old sheet is cached. Without JavaScript, wording A shows. Other pages' own end-of-page links keep wording A. `waitlist.js` folds the two spans into one label before it switches the button to "Join the waiting list" when the beta is full. `analytics.js` adds `cta_variant` (`a`, `b` or `none`) to `cta_click`, `waitlist_form_start`, `generate_lead` and `sign_up`, reads `cta_label` from the wording on screen (innerText), and tags Clarity recordings with `cta_variant`. To read the result in Google Analytics, register `cta_variant` as an event-scoped custom dimension (Admin > Custom definitions), then compare `generate_lead` per page view by variant. To end the test, keep the winning span, delete the other span, the `<style>` line and the pick in the header script.

## Sign-up jump

On a computer with a mouse (`(hover: hover) and (pointer: fine)`), a mouse click on a link to `#join` or `#waitlist` on a page with the form (the home page and `/features/`, which both load `combined.js`), or arriving at `/#waitlist` or `/#join`, puts the cursor in First name (`assets/combined.js`, "Sign-up jump"; focus never scrolls). Keyboard activation keeps the browser's own jump to the section, phones and tablets are left alone, and on arrival it gives up after 4 s or as soon as the visitor presses a key, clicks or scrolls. While it focuses, `window.bpAutoFocus` is true, so `analytics.js` does not count it as `waitlist_form_start` and `waitlist.js` does not load the Turnstile check yet (that still waits for the visitor's own first focus in the form). `node scripts/check.mjs` fails if a page with the shared header (other than 404, film, beta and the waitlist link pages) has no sign-up action in the last 40% of `<main>` (UX audit finding 9).

## Screenshots

Real app screenshots live in `assets/shots/` and are placed in the `#studio` section of `index.html`; to add one, copy an `<li>` line there. The `#templates` block shows eight covers from `assets/designs/` and links to `/linkedin-carousel-templates/`.

## Microsoft Clarity

Since 2026-11-29 (owner decision, same setup as promptspend.com) the second block of `assets/analytics.js` loads Microsoft Clarity (session recordings and heatmaps) on every briopost.com page, after the page has painted. Project "Briopost" in clarity.microsoft.com, ID `zlbyvgonjx` (`CLARITY_PROJECT_ID`; public by design). It never loads on a page whose address or referrer carries a private field (`token`, `invite`, `email`, `code`, `key`, or any `@`), because Clarity records the address as it is. Before the tag loads, every form, input, text box, free tool (`.tool`) and the home page sample (`#preview`) gets `data-clarity-mask="true"`, so nothing a visitor types is recorded. Like Google Analytics it treats every region alike (storage granted through `consentv2`) and has no banner. Add `?clarity_debug=1` to test away from briopost.com. `scripts/test-analytics-privacy.mjs` checks all of this. The privacy policy (section 8) describes it; that text comes from `docs/legal/build_legal.py` in the studio repo.

Since 2026-11-29 (owner decision, same as promptspend.com) the third block of `assets/analytics.js` loads three more tools on briopost.com, after paint: **Ahrefs Web Analytics** (no cookies; project "Briopost" in Ahrefs, `AHREFS_KEY`), the **Meta Pixel** (dataset "Briopost website" `1479627704313393` in the Briopost LLC business portfolio, `META_PIXEL_ID`) and the **LinkedIn Insight Tag** (ad account Briopost LLC `561135050`, partner ID `10483900` in `LINKEDIN_PARTNER_ID`; an empty ID switches that tool off). All three IDs are public by design. They follow the same rule as Clarity: never on a page whose address or referrer carries `token`, `invite`, `email`, `code`, `key` or an `@`. Meta's automatic set-up (`autoConfig`) is off, the pixel gets no customer details, and a beta tester sign-up sends only Meta's `Lead` event and LinkedIn's "Briopost beta sign-up (website)" conversion (`30878572`, `LINKEDIN_WAITLIST_CONVERSION`). Add `?ads_debug=1` to test away from briopost.com. `scripts/test-analytics-privacy.mjs` checks all of this, and Privacy Policy section 8 describes them. There is no cookie or consent banner on briopost.com, ever (owner decision 2026-11-29); the same test fails if a page or script adds one.

## Google Analytics 4

`assets/analytics.js` is loaded on every page with exactly `<script src="/assets/analytics.js" defer></script>` (the legal-page generator emits the same line). It holds `const GA_MEASUREMENT_ID = "";` near the top. While that is empty the file does nothing: no Google request, no cookies, no events. To switch it on, paste the Measurement ID from Google Analytics (Admin > Data streams > the briopost.com stream, it looks like `G-AB12CD34EF`) between the quotes and merge. It counts every visitor, with no consent banner (the owner's decision), and only on briopost.com; add `?ga_debug=1` to an address to test anywhere else and see the visit in GA's DebugView.

**Google Analytics admin settings** (property `p563907105` under the Crestwood Holdings account `a414098423`, stream briopost.com, `G-5996X6Z2PP`; set 2026-11-29 to match promptspend.com, owner decision). The privacy policy (section 8) rests on them, so if any changes, change the policy in the same breath: Google signals **on** (all 307 regions); ads personalization allowed in **all regions**; granular location and device data **on**; user-provided data collection **on**, with **automatically detected** user-provided data (Google's tag hashes the email typed into the beta tester form and sends only the hash; acknowledgements dated 2026-11-29); event and user data retention **14 months**, reset on new activity **on**; data redaction **on** for email addresses; no URL query-parameter redaction (this file already rebuilds every address from an allowlist, see `page_view` below); all four account data-sharing options **on** (controller terms accepted 2026-10-29); every Enhanced measurement option **on** (page views, scrolls, outbound clicks, site search, form interactions, video engagement, file downloads) **except page changes based on browser history, off since 2026-11-29**: the customer app my.briopost.com shares this stream and sends its own cleaned page views (briopost `src/lib/appTracking.ts`), so history-based page views would double-count app screens and carry the raw address and title; briopost.com itself never changes pages through browser history, so it loses nothing. Because Google counts outbound clicks (`click` with `outbound`) and `file_download` itself, this file no longer sends its own `outbound_click` or `file_download` (removed 2026-11-29 to stop double counting). In the tag, every consent type is granted in every region and `allow_google_signals` / `allow_ad_personalization_signals` are true; Global Privacy Control and Do Not Track are not honored.

Events it sends (all only when the ID is set):

| Event | When |
| --- | --- |
| `page_view` | Every page except those whose address or referrer has a private field (`token`, `invite`, `email`, `code`, `key`, or an @ sign): Google Analytics does not run there at all, like Clarity, Ahrefs, Meta and LinkedIn (launch review finding 32). Elsewhere `analytics.js` first rewrites the address bar with `history.replaceState` to the allowlisted address (the `?ref=` source added as `utm_` tags), because Google's automatic page view sends the browser's raw address as `dl` whatever `page_location` says, even with `send_page_view` off (measured with the real gtag.js on 2026-11-29); an extra `page_view` event would double count. `?ref=tag` links count as source `tag`, medium `referral`, campaign `ref_link` unless the link already has `utm_` tags. The address sent to Google is rebuilt from an allowlist (`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `gclid`, `gbraid`, `wbraid`, `ref`): every other field, including the confirm/unsubscribe `?token=` and a beta tester's `?invite=` code, is dropped, and `page_location` / `page_referrer` are always set explicitly. `scripts/test-analytics-privacy.mjs` (run by the check) proves it with a model of gtag; `scripts/test-analytics-gtag.mjs` (needs Playwright, not part of the check) proves it against Google's real gtag.js with the collect request intercepted. |
| `waitlist_form_start` | First time someone clicks into a waitlist form (`form_location`: `hero` or `waitlist_section`). |
| `generate_lead` and `sign_up` | A new sign-up the server accepted ("Check your inbox"). Mark `generate_lead` as a key event in GA. |
| `waitlist_already_joined` | The address was already confirmed. |
| `waitlist_error` | A sign-up failed (`error_reason`: `validation`, `closed`, `rate_limited`, `rejected`, `server_<code>`, `network`), or a confirm/unsubscribe link failed (`invalid_link`, `missing_code`, ...). |
| `waitlist_confirmed` / `waitlist_unsubscribed` | On `/waitlist/confirm/` and `/waitlist/unsubscribe/` after the server says it worked. |
| `cta_click` | Any main button (`.btn` or `.button`: "Become a beta tester", "See all 150 carousel designs", Confirm, Unsubscribe, "Open Briopost") or any link to `#waitlist` (`cta_label`, `cta_location`). |
| `demo_interaction` | The sample (`#preview`) and the scripted moments, with `demo_action` and `demo_value` (`(none)` when there is nothing to add). In the sample: `sample_topic` (sales, leadership, career), `brand_switch` (midnight, harbor, daylight), `size_switch` (portrait, square), `chart_kind` (bar, line, area), `shape_own` (never the words), `format_tab` (carousel, graphic, text, poll), `next_slide`, `previous_slide`, `go_to_slide` (slide number), `poll_vote` (the sample option), `poll_reset`. Around it: `give_ok` and `take_back_ok` (the "Give my OK" card), `cost_preview` and `cost_reset` (the cost moment). The calendar has no controls and sends nothing. |
| `faq_open` | A question opened in the home page FAQ. |
| `scroll_depth` | 25, 50, 75 and 90 percent of a page read (`percent_scrolled`). |
| `email_click` | An email link. (Links to other sites and file downloads are Google's own `click` and `file_download` events.) |
| `page_not_found` | The 404 page. |
| `tool_use` | A control in a free tool (`tool_name`: `post_formatter`, `size_checker`, `hook_preview` or `slide_planner`; `tool_action`: e.g. `bold`, `bullets`, `see_more`, `draft_on`, `hook_edit`, `hook_add`, `hook_remove`, `plan_update`, `shape_switch`, `clear`). Never the text. |
| `tool_copy` | A Copy button in the post formatter, the hook preview ("Copy hook N") or the slide planner ("Copy as plain text"). |
| `tool_result` | The size checker read a file (`size_match`: `portrait`, `square`, `story`, `wide`, `banner` or `none`; `file_kind`: `image` or `pdf`). Never the file. |
| `tool_error` | The size checker could not read a file (`error_reason`). |

`assets/waitlist.js` tells the analytics file what happened through a page event (`briopost:waitlist`); it sends nothing itself.

## Search engines

- Every indexed page has a unique title and description, a canonical `https://briopost.com/.../` address matching `sitemap.xml`, Open Graph and Twitter tags, and `lang="en-US"`. `/waitlist/confirm/`, `/waitlist/unsubscribe/` and `404.html` are `noindex, follow` and stay out of the sitemap.
- `sitemap.xml` lists each indexed page with `<lastmod>`; the check fails if a page's "Last updated" date is newer than its `lastmod`, so update both together. It also fails if a page's `index.html` has a git commit (or, locally, an uncommitted change) dated after its `lastmod`; set `lastmod` to the date the message names (CI checks out the full history for this). `robots.txt` names the sitemap.
- Structured data (JSON-LD): Organization (Briopost LLC), WebSite, WebPage (with an ImageObject as `primaryImageOfPage`), FAQPage on the home page; BreadcrumbList on inner pages; Article on the how-to guides. No SoftwareApplication (removed 2026-11-28): Google requires a price plus real star ratings or reviews for it, and Ahrefs reported it as an error on 9 pages. Add it back only with real reviews; `scripts/check.mjs` fails on one without `offers` and `aggregateRating` or `review`. A FAQPage must repeat the page's visible `<details><summary>`/`<p>` questions and answers word for word, in order; `scripts/check.mjs` compares them.
- `404.html` is what GitHub Pages shows for any missing address, so its links all start with `/`.
- `site.webmanifest` and `assets/icon-*.png` (drawn by `scripts/render-link-card.py`) give phones and browsers the app icon.
- **IndexNow**: `8d289821e8f67d141300ba6699bebfed.txt` at the site root is the public IndexNow key (public by design, not a secret). After a push to `main` that changes a page, the sitemap or `llms.txt`, `.github/workflows/indexnow.yml` waits for GitHub Pages to publish, then `scripts/indexnow.mjs` sends the sitemap's addresses to `api.indexnow.org` (Bing, Yandex and others). Run it by hand from the Actions tab (Run workflow), or preview with `node scripts/indexnow.mjs --dry-run`.
- **Google Search Console**: verify `briopost.com` as a Domain property (a DNS TXT record in Cloudflare), then submit `https://briopost.com/sitemap.xml`.
- **Bing Webmaster Tools**: no verification file is needed. Sign in at bing.com/webmasters and choose "Import from Google Search Console"; it copies the site and sitemap.
