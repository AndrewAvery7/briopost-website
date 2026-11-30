/* Briopost Google Analytics 4 (every feature on, see the consent line below). Loaded on every page with <script src="/assets/analytics.js" defer></script>.
   Off until a Measurement ID is filled in below: with an empty ID this file does nothing at all
   (no Google request, no cookies, no events).
   Like Clarity, Ahrefs, the Meta Pixel and the LinkedIn tag below, it never runs on a page whose address or referrer
   carries a private field (a confirm/unsubscribe token, a beta tester's invite code, an email address, a code or key):
   the policy says no tracker runs on those personal-link pages. Everywhere else the address bar itself is cleaned first
   (history.replaceState, below), because Google's automatic page view sends the browser's raw address (dl) whatever
   page_location says, and it still fires with send_page_view off (checked against the real gtag.js 2026-11-29). */
(function () {
  'use strict';

  // ===== Google Analytics 4 Measurement ID =====
  // Paste the ID from Google Analytics (Admin > Data streams > briopost.com), for example "G-AB12CD34EF".
  // It is not a secret. Leave it as "" to keep Google Analytics switched off.
  const GA_MEASUREMENT_ID = "G-5996X6Z2PP";
  // ==============================================

  if (!/^G-[A-Z0-9]{4,20}$/.test(GA_MEASUREMENT_ID)) return;

  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  // Count only the live site. Add ?ga_debug=1 to any address to test elsewhere; it also shows the visit in
  // Google Analytics' DebugView (Admin > DebugView).
  var debug = params.get('ga_debug') === '1';
  if (!/(^|\.)briopost\.com$/.test(location.hostname) && !debug) return;

  // Fields whose value is private. A page whose address or referrer has any of them never loads Google Analytics.
  var PRIVATE_FIELDS = ['token', 'invite', 'email', 'code', 'key'];
  function hasPrivate(href) {
    if (!href) return false;
    var u;
    try { u = new URL(href, location.href); } catch (e) { return true; }
    if (/@|%40/.test(u.search + u.hash)) return true;
    var hash = new URLSearchParams(u.hash.replace(/^#/, ''));
    return PRIVATE_FIELDS.some(function (k) { return u.searchParams.has(k) || hash.has(k); });
  }
  if (hasPrivate(location.href) || hasPrivate(document.referrer)) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  var gtag = window.gtag;

  var config = {};
  if (debug) config.debug_mode = true;
  // A link like briopost.com/?ref=newsletter counts as source "newsletter", unless the link already has utm_ tags
  // (or an ad click ID), which Google Analytics reads on its own.
  var ref = (params.get('ref') || '').replace(/[^\w.\-]/g, '').slice(0, 60);
  var tagged = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'gclid', 'gbraid', 'wbraid'].some(function (k) { return params.has(k); });
  // The address Google sees is rebuilt from an allowlist: only these attribution fields are kept, and every other query
  // field is dropped (the confirm/unsubscribe ?token=, a beta tester's personal ?invite= code, an email address, and
  // anything unknown). The #fragment is dropped too. Google never reads the raw address: page_location and
  // page_referrer are always set explicitly.
  // Ad click ids (fbclid for Meta's _fbc, li_fat_id for LinkedIn, msclkid for Microsoft Ads, and similar) stay too: the
  // address bar is rewritten from this list before the Meta Pixel, the LinkedIn tag and Clarity read it, and dropping
  // them would stop ad clicks being credited to the ads. They are ad identifiers, never anything the visitor typed.
  var KEEP = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'gclid', 'gbraid', 'wbraid', 'dclid',
    'fbclid', 'li_fat_id', 'msclkid', 'ttclid', 'twclid', 'ref'];
  function safeAddress(href) {
    var src;
    try { src = new URL(href, location.href); } catch (e) { return ''; }
    if (!/^https?:$/.test(src.protocol)) return '';
    var out = new URL(src.origin + src.pathname);
    KEEP.forEach(function (k) {
      var v = src.searchParams.get(k);
      if (v !== null) out.searchParams.set(k, v.slice(0, 200));
    });
    return out.href;
  }
  var url = new URL(safeAddress(location.href));
  if (ref && !tagged) {
    url.searchParams.set('utm_source', ref);
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'ref_link');
  }
  config.page_location = url.href;
  // Google's own page view reads the address the browser shows, so show it the cleaned one: unknown fields and the
  // attribution rewrite above go into the address bar (nothing else on the site reads any other field; waitlist.js and
  // visit.js still find ?ref=). The #fragment stays; the debug switches stay so a test run keeps working.
  try {
    var bar = new URL(url.href);
    ['ga_debug', 'clarity_debug', 'ads_debug'].forEach(function (k) { if (params.has(k)) bar.searchParams.set(k, params.get(k)); });
    var wanted = bar.pathname + bar.search + location.hash;
    if (wanted !== location.pathname + location.search + location.hash && window.history && history.replaceState) history.replaceState(history.state, '', wanted);
  } catch (e) { /* if the address cannot be rewritten, Google still gets the cleaned page_location below */ }
  var referrer = document.referrer ? safeAddress(document.referrer) : '';
  if (referrer) config.page_referrer = referrer;

  // Everything Google Analytics offers is on (owner decision 2026-11-29, same as promptspend.com): every consent type is
  // granted in every region (no regional default, no banner), Google signals and ad personalization are on, and Global
  // Privacy Control and "Do Not Track" are not honored. User-provided data collection (Google hashes the email typed into
  // the beta tester form before sending it) is switched on in Google Analytics' own admin, not here.
  gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
  config.allow_google_signals = true;
  config.allow_ad_personalization_signals = true;
  gtag('js', new Date());
  // Every later event uses the cleaned addresses too.
  gtag('set', referrer ? { page_location: config.page_location, page_referrer: referrer } : { page_location: config.page_location });
  gtag('config', GA_MEASUREMENT_ID, config);
  // Google's own script (about 150 KB) loads only after the page has loaded and painted, so it never competes with the
  // page's fonts, styles and first picture. Everything sent before then waits in dataLayer and goes out once it loads.
  var tagAdded = false;
  function addTag() {
    if (tagAdded) return;
    tagAdded = true;
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_MEASUREMENT_ID);
    document.head.appendChild(tag);
  }
  function afterPaint() {
    if (window.requestIdleCallback) window.requestIdleCallback(addTag, { timeout: 2000 });
    else setTimeout(addTag, 1);
  }
  if (document.readyState === 'complete') afterPaint();
  else window.addEventListener('load', afterPaint);

  function track(name, data) {
    try { gtag('event', name, data || {}); } catch (e) { /* analytics must never break the page */ }
  }
  function clean(text, max) { return String(text || '').replace(/\s+/g, ' ').trim().slice(0, max || 100); }
  // Which sign-up button wording this visitor sees (README "Button wording test"): 'a', 'b', or 'none' on pages
  // without the shared header.
  function ctaVariant() {
    var v = null;
    try { v = document.documentElement.getAttribute('data-cta'); } catch (e) { /* never break the page */ }
    return v === 'a' || v === 'b' ? v : 'none';
  }
  var formNames = { 'hw-form': 'hero', 'wl-form': 'waitlist_section' };
  // Where on the page something sits: the waitlist form, the nearest section (by id or its heading), or header / footer.
  function where(node) {
    var form = node.closest('form.wl-form');
    if (form && formNames[form.id]) return formNames[form.id];
    var section = node.closest('section, header, footer, main, [id="preview"]');
    if (!section) return 'page';
    var label = section.id || (section.getAttribute('aria-labelledby') || '').replace(/-title$/, '');
    return label || section.tagName.toLowerCase();
  }

  // ----- Waitlist (events come from assets/waitlist.js, which says what happened) -----
  // The free tools (assets/pages/formatter.js, size-checker.js) report which control was used. Never the visitor's
  // text or file: only the tool, the action and, for the size checker, which size it matched (graphic_<size> when the
  // checker is set to Graphic; action 'mode' when someone switches between Carousel and Graphic).
  // hook-preview.js and slide-planner.js report the same way (hook_preview, slide_planner).
  // contrast-checker.js (on the brand kit guide) reports as contrast_checker: only swap, example and suggest.
  // tool-scorecard.js (on the choose-a-tool checklist) reports as tool_scorecard: add, remove, example, copy, clear.
  var TOOL_NAMES = { post_formatter: 1, size_checker: 1, hook_preview: 1, slide_planner: 1, contrast_checker: 1, tool_scorecard: 1 };
  document.addEventListener('briopost:tool', function (e) {
    var d = e.detail || {};
    var tool = TOOL_NAMES.hasOwnProperty(d.tool) ? d.tool : 'post_formatter';
    if (d.action === 'copy') track('tool_copy', { tool_name: tool });
    else if (d.action === 'checked') track('tool_result', { tool_name: tool, size_match: String(d.match || 'none').slice(0, 20), file_kind: d.kind === 'pdf' ? 'pdf' : 'image' });
    else if (d.action === 'error') track('tool_error', { tool_name: tool, error_reason: String(d.reason || 'unknown').slice(0, 30) });
    else if (d.action) track('tool_use', { tool_name: tool, tool_action: String(d.action).slice(0, 20) });
  });

  document.addEventListener('briopost:waitlist', function (e) {
    var d = e.detail || {};
    var form = formNames[d.form] || d.form || 'page';
    if (d.action === 'joined') {
      if (d.status === 'check_email') {
        track('generate_lead', { form_location: form, lead_source: ref || '(none)', method: 'waitlist', cta_variant: ctaVariant() });
        track('sign_up', { method: 'waitlist', form_location: form, cta_variant: ctaVariant() });
      } else {
        track('waitlist_already_joined', { form_location: form });
      }
    } else if (d.action === 'error') {
      track('waitlist_error', { form_location: form, error_reason: d.reason || 'unknown' });
    } else if (d.action === 'confirmed') {
      track('waitlist_confirmed', { confirm_status: d.status || 'confirmed' });
    } else if (d.action === 'unsubscribed') {
      track('waitlist_unsubscribed', {});
    } else if (d.action === 'link_error') {
      track('waitlist_error', { form_location: d.page || 'link', error_reason: d.reason || 'unknown' });
    }
  });

  // First time someone starts filling in a waitlist form (once per form per page view).
  var started = {};
  function formStart(e) {
    var form = e.target && e.target.closest && e.target.closest('form.wl-form');
    if (!form || started[form.id] || !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    // combined.js puts the cursor in First name after a sign-up link on a desktop (window.bpAutoFocus is true only
    // during that call): that is not the visitor starting the form, so it is not counted.
    if (e.type === 'focusin' && window.bpAutoFocus) return;
    started[form.id] = true;
    track('waitlist_form_start', { form_location: formNames[form.id] || form.id, cta_variant: ctaVariant() });
  }
  ['focusin', 'input', 'change'].forEach(function (type) { document.addEventListener(type, formStart, true); });

  // ----- The home page film (#briopost-film): started, halfway, finished, once each per page view. Nothing about the
  // visitor. Media events do not bubble, so these listen on the way down (capture), like the click tracking below.
  var filmSent = {};
  function filmOnce(e, key, name, extra) {
    var t = e.target;
    if (!t || t.id !== 'briopost-film' || filmSent[key]) return;
    filmSent[key] = 1;
    track(name, Object.assign({ video_title: 'briopost_overview' }, extra || {}));
  }
  document.addEventListener('play', function (e) { filmOnce(e, 'start', 'video_start'); }, true);
  document.addEventListener('timeupdate', function (e) {
    var t = e.target;
    if (t && t.duration && t.currentTime / t.duration >= 0.5) filmOnce(e, 'half', 'video_progress', { video_percent: 50 });
  }, true);
  document.addEventListener('ended', function (e) { filmOnce(e, 'done', 'video_complete'); }, true);

  // ----- Clicks: calls to action, email links, the interactive sample (Google counts outside links and downloads) -----
  // Listened to on the way down (capture), before assets/sample/sample.js redraws the sample and replaces the clicked button.
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    // The scripted moments on the home page (assets/home.js): the "Give my OK" card and the cost before an AI action.
    var okBtn = target.closest('#ok-confirm, #ok-undo');
    if (okBtn) { track('demo_interaction', { demo_action: okBtn.id === 'ok-confirm' ? 'give_ok' : 'take_back_ok', demo_value: '(none)' }); return; }
    var costBtn = target.closest('#cost-btn');
    if (costBtn) {
      var costDemo = document.getElementById('cost-demo');
      track('demo_interaction', { demo_action: costDemo && costDemo.getAttribute('data-state') === 'done' ? 'cost_reset' : 'cost_preview', demo_value: '(none)' });
      return;
    }

    // The interactive sample (assets/sample/sample.js) inside #preview. Only which control was used is sent, never the
    // visitor's own words (the "Shape it" text stays on the page).
    var demo = target.closest('#preview button');
    if (demo) {
      var action = '', value = '';
      if (demo.getAttribute('role') === 'tab') { action = 'format_tab'; value = demo.getAttribute('data-format'); }
      else if (demo.hasAttribute('data-step')) { action = Number(demo.getAttribute('data-step')) > 0 ? 'next_slide' : 'previous_slide'; }
      else if (demo.hasAttribute('data-slide')) { action = 'go_to_slide'; value = String(Number(demo.getAttribute('data-slide')) + 1); }
      else if (demo.hasAttribute('data-vote')) { action = 'poll_vote'; value = clean(demo.textContent.replace('Your choice', '').replace(/\d+%$/, ''), 60); } // a sample option, never typed text
      else if (demo.classList.contains('reset-vote')) { action = 'poll_reset'; }
      else if (demo.hasAttribute('data-topic')) { action = 'sample_topic'; value = demo.getAttribute('data-topic'); }
      else if (demo.hasAttribute('data-brand')) { action = 'brand_switch'; value = demo.getAttribute('data-brand'); }
      else if (demo.hasAttribute('data-size')) { action = 'size_switch'; value = demo.getAttribute('data-size'); }
      else if (demo.hasAttribute('data-chart')) { action = 'chart_kind'; value = demo.getAttribute('data-chart'); }
      else if (demo.classList.contains('shape-btn')) { action = 'shape_own'; } // the visitor's own words are never sent
      // On the home page #preview also holds the hero sign-up; its button is not a sample control, so it falls through to
      // the call-to-action tracking below.
      if (action) { track('demo_interaction', { demo_action: action, demo_value: value || '(none)' }); return; }
    }

    // Primary buttons and links ("Become a beta tester" buttons and links, "See all 150 carousel designs", Confirm /
    // Unsubscribe, "Open Briopost"). Buttons use the class "btn" (site.css) or the older "button".
    var cta = target.closest('a.btn, button.btn, a.button, button.button, a[href$="#waitlist"]');
    if (cta) {
      track('cta_click', {
        // innerText: only the wording on screen (a button in the wording test holds both, one hidden).
        cta_label: clean(cta.innerText || cta.textContent, 60) || clean(cta.getAttribute('aria-label'), 60),
        cta_variant: ctaVariant(),
        cta_location: where(cta),
        link_url: cta.getAttribute('href') || '(button)'
      });
    }

    var link = target.closest('a[href]');
    if (!link) return;
    var href = link.getAttribute('href');
    if (/^mailto:/i.test(href)) {
      track('email_click', { link_location: where(link) });
      return;
    }
    // Outbound links and file downloads are counted by Google Analytics' own Enhanced measurement (events "click" with
    // outbound=true, and "file_download"), switched on 2026-11-29 to match promptspend.com, so this file no longer sends them.
  }, true);

  // ----- Questions opened on the home page -----
  document.addEventListener('toggle', function (e) {
    var details = e.target;
    if (!details || details.tagName !== 'DETAILS' || !details.open) return;
    var summary = details.querySelector('summary');
    track('faq_open', { faq_question: clean(summary ? summary.textContent : '', 100) });
  }, true);

  // ----- How far down the page people read: 25, 50, 75 and 90 percent, once each -----
  var marks = [25, 50, 75, 90];
  var reached = {};
  var pending = false;
  function measure() {
    pending = false;
    var doc = document.documentElement;
    var scrollable = doc.scrollHeight - window.innerHeight;
    var percent = scrollable <= 0 ? 100 : Math.round(((window.scrollY || doc.scrollTop) / scrollable) * 100);
    marks.forEach(function (m) {
      if (percent >= m && !reached[m]) {
        reached[m] = true;
        track('scroll_depth', { percent_scrolled: m });
      }
    });
    if (reached[90]) window.removeEventListener('scroll', onScroll);
  }
  function onScroll() {
    if (!pending) { pending = true; window.requestAnimationFrame(measure); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  // ----- Page not found -----
  if (document.body && document.body.hasAttribute('data-not-found')) {
    track('page_not_found', { page_path: location.pathname.slice(0, 120), page_referrer: referrer ? clean(referrer, 200) : '(none)' });
  }
})();

/* Microsoft Clarity: session recordings and heatmaps (owner decision 2026-11-29, same setup as promptspend.com).
   Clarity records clicks, taps, scrolling, mouse movement, the page's layout and text as it changes, the full address,
   the referrer, and the browser, device and approximate country. It sets two cookies on briopost.com (_clck, about a
   year; _clsk, one day) and Microsoft sets its own on clarity.ms and bing.com. The privacy policy lists all of this.
   - Live site only (briopost.com), like Google Analytics; ?clarity_debug=1 forces it elsewhere for a test.
   - Never on a page whose address or referrer carries a private field (a confirm/unsubscribe token, a beta tester's
     invite code, an email address): Clarity records the address as it is, so skipping the page is the only safe way.
   - Nothing a visitor types is recorded: every form, input and text box, the free tools (.tool) and the home page sample
     (#preview, whose "Shape it" box shows the visitor's own words) carry data-clarity-mask="true", which Clarity masks
     whatever the project's own masking mode. Clicks and scrolling there still count; the text shows as blocks.
   - Every region is treated alike, as Google Analytics is: Clarity is told storage is granted (its consentv2 call).
   Its script loads after the page has loaded and painted, so it never slows the first view. */
(function () {
  'use strict';
  // The Briopost project in Clarity (clarity.microsoft.com, project "Briopost"). Public by design: it is in the tag address.
  var CLARITY_PROJECT_ID = "zlbyvgonjx";
  // Fields whose value is private. A page whose address or referrer has any of them never loads Clarity.
  var PRIVATE_FIELDS = ['token', 'invite', 'email', 'code', 'key'];

  if (!/^[a-z0-9]{6,20}$/.test(CLARITY_PROJECT_ID)) return;
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  var debug = params.get('clarity_debug') === '1';
  if (!/(^|\.)briopost\.com$/.test(location.hostname) && !debug) return;

  function hasPrivate(href) {
    if (!href) return false;
    var u;
    try { u = new URL(href, location.href); } catch (e) { return true; }
    if (/@|%40/.test(u.search + u.hash)) return true;
    var hash = new URLSearchParams(u.hash.replace(/^#/, ''));
    return PRIVATE_FIELDS.some(function (k) { return u.searchParams.has(k) || hash.has(k); });
  }
  if (hasPrivate(location.href) || hasPrivate(document.referrer)) return;

  var MASK = 'form, input, textarea, select, [contenteditable], .tool, #preview';
  function maskAll() {
    var nodes = document.querySelectorAll(MASK);
    for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute('data-clarity-mask', 'true');
  }

  var added = false;
  function addTag() {
    if (added) return;
    added = true;
    maskAll();
    var w = window;
    w.clarity = w.clarity || function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
    w.clarity('consentv2', { ad_Storage: 'granted', analytics_Storage: 'granted' });
    // Button wording test (README): tag the recording with the wording this visitor sees, so Clarity can filter by it.
    try {
      var cta = document.documentElement.getAttribute('data-cta');
      if (cta === 'a' || cta === 'b') w.clarity('set', 'cta_variant', cta);
    } catch (e) { /* analytics must never break the page */ }
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.clarity.ms/tag/' + CLARITY_PROJECT_ID;
    document.head.appendChild(tag);
  }
  function afterPaint() {
    if (window.requestIdleCallback) window.requestIdleCallback(addTag, { timeout: 2000 });
    else setTimeout(addTag, 1);
  }
  if (document.readyState === 'complete') afterPaint();
  else window.addEventListener('load', afterPaint);
})();

/* Ahrefs Web Analytics, the Meta Pixel and the LinkedIn Insight Tag (owner decision 2026-11-29, same as promptspend.com).
   - Ahrefs Web Analytics counts visits without cookies: the page address and title, the referring site, language, screen
     size, browser and device, approximate country and outbound link clicks. Project "Briopost" in Ahrefs.
   - The Meta Pixel (dataset "Briopost website", business portfolio Briopost LLC) and the LinkedIn Insight Tag (ad account
     Briopost LLC) let Briopost show its own ads on Facebook, Instagram and LinkedIn to people who visited briopost.com, and
     count sign-ups that came from those ads. Meta sets the _fbp cookie on briopost.com (90 days) and _fbc after an ad
     click; LinkedIn and Meta also use their own cookies on their own websites.
   - Live site only (briopost.com); ?ads_debug=1 forces them elsewhere for a test.
   - Never on a page whose address or referrer carries a private field (a confirm/unsubscribe token, a beta tester's
     invite code, an email address): these tools record the address as it is, so skipping the page is the only safe way.
   - Nothing a visitor types is sent: Meta's automatic set-up (which reads buttons and page details) is switched off, the
     pixel gets no customer details (no advanced matching), and a sign-up sends only the event name, never the form.
   - An empty ID switches that tool off.
   Every script loads after the page has loaded and painted, so none of them slows the first view. */
(function () {
  'use strict';
  // Public by design: each one is in the tag's own address or code.
  var AHREFS_KEY = "cykL+HN4kul55+9v04w7AA";       // Ahrefs > Briopost project > Settings > Web Analytics
  var META_PIXEL_ID = "1479627704313393";           // Meta Events Manager > dataset "Briopost website"
  var LINKEDIN_PARTNER_ID = "10483900";                     // LinkedIn Campaign Manager > Briopost LLC > Insight Tag
  var LINKEDIN_WAITLIST_CONVERSION = 30878572;              // LinkedIn conversion "Briopost beta sign-up (website)" (Lead)
  // Fields whose value is private. A page whose address or referrer has any of them loads none of these tools.
  var PRIVATE_FIELDS = ['token', 'invite', 'email', 'code', 'key'];

  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  var debug = params.get('ads_debug') === '1';
  if (!/(^|\.)briopost\.com$/.test(location.hostname) && !debug) return;

  function hasPrivate(href) {
    if (!href) return false;
    var u;
    try { u = new URL(href, location.href); } catch (e) { return true; }
    if (/@|%40/.test(u.search + u.hash)) return true;
    var hash = new URLSearchParams(u.hash.replace(/^#/, ''));
    return PRIVATE_FIELDS.some(function (k) { return u.searchParams.has(k) || hash.has(k); });
  }
  if (hasPrivate(location.href) || hasPrivate(document.referrer)) return;

  var w = window;
  var useAhrefs = /^[A-Za-z0-9+\/=]{10,40}$/.test(AHREFS_KEY);
  var useMeta = /^\d{10,20}$/.test(META_PIXEL_ID);
  var useLinkedIn = /^\d{4,12}$/.test(LINKEDIN_PARTNER_ID);
  if (!useAhrefs && !useMeta && !useLinkedIn) return;

  if (useMeta) {
    var fbq = w.fbq = w.fbq || function () { fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments); };
    if (!w._fbq) w._fbq = fbq;
    fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; fbq.queue = fbq.queue || [];
    // No automatic button and page-detail collection, and no customer details: only the events below.
    fbq('set', 'autoConfig', false, META_PIXEL_ID);
    fbq('init', META_PIXEL_ID);
    fbq('track', 'PageView');
  }
  if (useLinkedIn) {
    w._linkedin_partner_id = LINKEDIN_PARTNER_ID;
    w._linkedin_data_partner_ids = w._linkedin_data_partner_ids || [];
    w._linkedin_data_partner_ids.push(LINKEDIN_PARTNER_ID);
    w.lintrk = w.lintrk || function (a, b) { w.lintrk.q.push([a, b]); };
    w.lintrk.q = w.lintrk.q || [];
  }

  // A confirmed beta tester sign-up (assets/waitlist.js) counts as a lead for the ads: the event name only.
  document.addEventListener('briopost:waitlist', function (e) {
    var d = e.detail || {};
    if (d.action !== 'joined' || d.status !== 'check_email') return;
    try { if (useMeta) w.fbq('track', 'Lead'); } catch (err) { /* tracking must never break the page */ }
    try { if (useLinkedIn) w.lintrk('track', { conversion_id: LINKEDIN_WAITLIST_CONVERSION }); } catch (err) { /* same */ }
  });

  var added = false;
  function addScript(src, extra) {
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = src;
    if (extra) extra(tag);
    document.head.appendChild(tag);
  }
  function addTags() {
    if (added) return;
    added = true;
    if (useAhrefs) addScript('https://analytics.ahrefs.com/analytics.js', function (t) { t.setAttribute('data-key', AHREFS_KEY); });
    if (useMeta) addScript('https://connect.facebook.net/en_US/fbevents.js');
    if (useLinkedIn) addScript('https://snap.licdn.com/li.lms-analytics/insight.min.js');
  }
  function afterPaint() {
    if (window.requestIdleCallback) window.requestIdleCallback(addTags, { timeout: 2000 });
    else setTimeout(addTags, 1);
  }
  if (document.readyState === 'complete') afterPaint();
  else window.addEventListener('load', afterPaint);
})();
