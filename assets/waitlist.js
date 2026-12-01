// Briopost waitlist: the sign-up form on the home page, and the confirm / unsubscribe pages under /waitlist/.
// The API address comes from the page's data-api attribute (https://app.briopost.com/api/waitlist).
// Messages from the server are shown with textContent only, never as HTML.
(function () {
  'use strict';
  var CONTACT = 'info@briopost.com';

  function call(api, path, options, timeoutMs) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
    var init = Object.assign({ mode: 'cors', credentials: 'omit', cache: 'no-store' }, options || {});
    if (controller) init.signal = controller.signal;
    return fetch(api.replace(/\/+$/, '') + path, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { http: res.status, body: body || {} };
      });
    }).finally(function () { if (timer) clearTimeout(timer); });
  }
  function postJSON(api, path, data, timeoutMs) {
    return call(api, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }, timeoutMs);
  }
  // Tells assets/analytics.js what happened (a page event only: it changes nothing here and sends nothing by itself).
  function signal(detail) {
    try { document.dispatchEvent(new CustomEvent('briopost:waitlist', { detail: detail })); } catch (e) { /* never break the form */ }
  }
  function serverText(body, fallback) {
    return body && typeof body.error === 'string' && body.error.trim() ? body.error.trim().slice(0, 300) : fallback;
  }

  // Cloudflare Turnstile (bot check). Used only when the form carries a non-empty data-turnstile-sitekey; with none, the
  // form behaves exactly as before and nothing is requested from Cloudflare. Its script loads the first time someone
  // starts filling in the form (or presses the button), never with the page. The challenge is invisible unless the
  // visitor must interact.
  var turnstileScript = null;
  function turnstileError() { var err = new Error('turnstile'); err.turnstile = true; return err; }
  function loadTurnstile() {
    if (turnstileScript) return turnstileScript;
    turnstileScript = new Promise(function (resolve, reject) {
      if (window.turnstile) { resolve(window.turnstile); return; }
      var tag = document.createElement('script');
      tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      tag.async = true;
      tag.defer = true;
      tag.onload = function () { if (window.turnstile) resolve(window.turnstile); else { turnstileScript = null; reject(turnstileError()); } };
      tag.onerror = function () { turnstileScript = null; reject(turnstileError()); };
      document.head.appendChild(tag);
    });
    return turnstileScript;
  }

  // ---------- "Did you mean ...@gmail.com?" ----------
  // A copy of the app repo's shared/emailTypo.ts (change both together). Added 2026-11-30 after a sign-up typed as
  // ...@gmsil.com: that domain accepts mail, so the confirmation went to a stranger, and the server's mail-server check
  // can't catch that. Only ever a suggestion: one click fixes the address; "Keep mine" (or pressing the button again)
  // keeps it as typed.
  var COMMON_EMAIL_DOMAINS = [
    'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'live.com',
    'msn.com', 'proton.me', 'protonmail.com', 'pm.me', 'ymail.com', 'rocketmail.com', 'mail.com', 'gmx.com', 'gmx.net',
    'zoho.com', 'fastmail.com', 'hey.com', 'yandex.com', 'att.net', 'comcast.net', 'verizon.net', 'sbcglobal.net',
    'cox.net', 'charter.net', 'bellsouth.net', 'earthlink.net', 'googlemail.com',
    'yahoo.co.uk', 'hotmail.co.uk', 'outlook.co.uk', 'live.co.uk', 'btinternet.com', 'yahoo.ca', 'yahoo.co.in',
    'rediffmail.com', 'outlook.in', 'gmx.de', 'web.de', 't-online.de', 'orange.fr', 'free.fr', 'laposte.net',
    'libero.it', 'qq.com', '163.com', '126.com', 'naver.com'
  ];
  var ALSO_REAL = ['email.com', 'cloud.com', 'inbox.com', 'usa.com', 'mail.ru', 'gmx.at', 'gmx.ch'];
  var ENDING_FIXES = {
    con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', cpm: 'com', comm: 'com', coom: 'com', cim: 'com', clm: 'com',
    'com.': 'com', ent: 'net', nte: 'net', nett: 'net', bet: 'net', ogr: 'org', orgg: 'org', prg: 'org'
  };
  var MATCHABLE = COMMON_EMAIL_DOMAINS.filter(function (d) { return d.split('.')[0].length >= 4; });
  var isKnownDomain = function (d) { return COMMON_EMAIL_DOMAINS.indexOf(d) !== -1 || ALSO_REAL.indexOf(d) !== -1; };
  function typoDistance(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = []; for (j = 0; j <= b.length; j++) d[i][j] = i === 0 ? j : j === 0 ? i : 0; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  function suggestEmail(raw) {
    var email = String(raw || '').trim();
    var at = email.lastIndexOf('@');
    if (at < 1 || at === email.length - 1) return null;
    var local = email.slice(0, at);
    var domain = email.slice(at + 1).toLowerCase().replace(/\.+$/, '');
    if (domain.indexOf('.') === -1 || /\s/.test(domain) || isKnownDomain(domain)) return null;
    var dot = domain.lastIndexOf('.');
    var ending = domain.slice(dot + 1);
    if (Object.prototype.hasOwnProperty.call(ENDING_FIXES, ending)) domain = domain.slice(0, dot) + '.' + ENDING_FIXES[ending];
    if (isKnownDomain(domain)) return local + '@' + domain;
    if (domain.length >= 7) {
      var allowed = domain.length >= 11 ? 2 : 1, best = null, bestDistance = allowed + 1;
      MATCHABLE.forEach(function (known) {
        if (Math.abs(known.length - domain.length) > allowed) return;
        var dist = typoDistance(domain, known);
        if (dist < bestDistance) { best = known; bestDistance = dist; }
      });
      if (best) return local + '@' + best;
    }
    var fixed = local + '@' + domain;
    return fixed.toLowerCase() === email.toLowerCase() ? null : fixed;
  }
  window.briopostSuggestEmail = suggestEmail; // read by scripts/check.mjs, which tests the rules

  // ---------- Home page forms ----------
  // Two forms share this code: the short one in the hero (prefix "hw": first name and email) and the full one in the
  // #waitlist section (prefix "wl": adds the optional role). One status check opens or closes both.
  // Visitors read "beta tester" wording everywhere; the ids, event names and API keep the older "waitlist" names.
  var source = '';
  try {
    source = (new URLSearchParams(location.search).get('ref') || '').replace(/[^\w .\-]/g, '').trim().slice(0, 60);
  } catch (e) { source = ''; }
  // A beta tester's personal link also carries ?invite=<code> (one single-use code per person, made in the studio's
  // Settings > Waitlist). It is sent only with the sign-up itself, never with the page-visit counter.
  // The code is a credential, so once read it is kept in this tab's sessionStorage and taken out of the address bar
  // (history.replaceState): it is not left in the address, the history, a copied link or what later scripts read. A
  // refresh keeps ?ref=beta-testers in the address and finds the code again in sessionStorage. If the browser refuses
  // storage, the code stays in the address so the form still works.
  var INVITE_KEY = 'bp-invite';
  var cleanInvite = function (v) { return String(v || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 64); };
  var invite = '';
  try {
    var pageParams = new URLSearchParams(location.search);
    invite = cleanInvite(pageParams.get('invite'));
    if (invite) {
      sessionStorage.setItem(INVITE_KEY, invite);
      if (sessionStorage.getItem(INVITE_KEY) === invite && window.history && history.replaceState) {
        pageParams.delete('invite');
        var rest = pageParams.toString();
        history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
      }
    } else if (/^(?:beta-testers|ut-classmates)$/i.test(source)) {
      invite = cleanInvite(sessionStorage.getItem(INVITE_KEY)); // only on a tester link (the same list as TESTER_REFS below)
    }
  } catch (e) { /* no storage: keep whatever was read from the address */ }
  var forgetInvite = function () { try { sessionStorage.removeItem(INVITE_KEY); } catch (e) { /* ignore */ } };
  // The beta tester link: the same form, but confirming the email gives a free test account on
  // my.briopost.com straight away (the API decides; worker/lib/waitlistTesters.ts in the app repo). Keep this list in step
  // with TESTER_SOURCES there. The words change here only so the visitor knows what they are signing up for.
  var TESTER_REFS = ['beta-testers', 'ut-classmates'];   // ut-classmates: the older link, still accepted
  var testerLink = TESTER_REFS.indexOf(source.toLowerCase()) !== -1 && invite.length > 0;  // the tag alone grants nothing (FX-03)
  // Open beta (the app's launch switch "open_beta", read from /status): every confirmed sign-up gets a beta account, so
  // every visitor sees the tester wording.
  var openBeta = false;
  // The beta is full (/status says full: true, from the testers list reaching its limit): sign-ups still work, but they
  // join a waiting list, so no page promises a beta account.
  var full = false;
  var asTester = function () { return !full && (testerLink || openBeta); };
  // The sign-in address the API sends back is used only if it is one of Briopost's own app addresses.
  var safeSignIn = function (url) {
    return typeof url === 'string' && /^https:\/\/(my|staging)\.briopost\.com\/$/.test(url) ? url : 'https://my.briopost.com/';
  };
  var testerReady = function (body) { return !!(body && body.tester && body.tester.status === 'ready'); };
  var appendLink = function (parent, url, text) {
    var a = document.createElement('a');
    a.className = 'button';
    a.href = safeSignIn(url);
    a.textContent = text;
    var wrap = document.createElement('span');
    wrap.style.display = 'block';
    wrap.style.marginTop = '12px';
    wrap.appendChild(a);
    parent.appendChild(wrap);
  };
  // Testers also get the beta guide (/beta/): how to start, what to try, how to send feedback.
  var appendGuide = function (parent) {
    var a = document.createElement('a');
    a.href = '/beta/';
    a.textContent = 'Read the two-minute beta tester guide';
    a.style.display = 'inline-block';
    a.style.marginTop = '14px';
    a.style.textDecorationColor = 'var(--orange)';
    parent.appendChild(a);
  };

  function setupForm(prefix) {
    var form = document.getElementById(prefix + '-form');
    if (!form) return null;
    var el = function (name) { return document.getElementById(prefix + '-' + name); };
    var api = form.getAttribute('data-api');
    var fields = el('fields');
    var closed = el('closed');
    var msg = el('msg');
    var submit = form.querySelector('button[type="submit"]');
    var submitHTML = submit.innerHTML;
    var nameInput = el('name');
    var emailInput = el('email');
    var roleInput = el('role');
    var honeypot = el('website');
    var done = el('done');
    var doneTitle = el('done-title');
    var doneText = el('done-text');
    var startedAt = Date.now();
    var busy = false;
    var sitekey = (form.getAttribute('data-turnstile-sitekey') || '').trim();
    var offer = document.getElementById(prefix === 'hw' ? 'hw-offer' : 'wl-consent');
    var next = el('next'); // "We email you to confirm. Then we send beta invitations...": not for an invited tester
    // The consent line always keeps its Privacy Policy link, whatever words replace the rest of the line.
    var privacyLink = offer && offer.querySelector('a[href="/privacy/"]');
    var setOffer = function (text) {
      if (!offer) return;
      var link = privacyLink ? privacyLink.cloneNode(true) : document.createElement('a');
      if (!privacyLink) { link.href = '/privacy/'; link.textContent = 'Privacy Policy'; }
      offer.textContent = text + ' ';
      offer.appendChild(link);
    };
    var invited = function () {
      submitHTML = submitHTML.replace(/Become a beta tester|Save my spot|Join the waiting list/, 'Become a beta tester');
      submit.innerHTML = submitHTML;
      if (next) next.hidden = true;
      // Short on purpose (UX audit 2026-11-30, finding 10): the heading and lead above already say how joining works.
      setOffer((testerLink ? 'You\u2019re invited to be a Briopost beta tester. ' : '')
        + 'We only email you about your beta account and Briopost\u2019s launch.');
    };
    // The beta is full: the same form, in waiting-list words, with no promise of an account.
    var waiting = function () {
      // The home page button carries both wordings of the button test (header partial, data-cta on <html>): fold them
      // into one plain label first, so neither wording is left showing beside "Join the waiting list".
      submitHTML = submitHTML.replace(/<span class="cta-a">([\s\S]*?)<\/span><span class="cta-b">[\s\S]*?<\/span>/, '$1')
        .replace(/Become a beta tester|Save my spot/, 'Join the waiting list');
      submit.innerHTML = submitHTML;
      setOffer('The beta is full for now. Enter your first name and email and confirm your email to join the waiting list, and we\u2019ll email you as soon as a place opens. We\u2019ll only email you about your place and Briopost\u2019s launch.');
      if (next) { next.textContent = 'We email you to confirm. Then you\u2019re on the list, and we email you as soon as a place opens.'; next.hidden = false; }
      var lead = prefix === 'wl' ? document.querySelector('.join-lead') : null;
      if (lead) lead.textContent = 'The beta is full for now. Leave your first name and email to join the waiting list, and we\u2019ll email you as soon as a place opens.';
    };
    if (testerLink) invited();

    // The bot check token for one sign-up (empty when the form has no site key).
    var tsId = null;
    var tsBox = null;
    var tsHandlers = null;
    var getToken = function () {
      if (!sitekey) return Promise.resolve('');
      return loadTurnstile().then(function (ts) {
        return new Promise(function (resolve, reject) {
          var timer = setTimeout(function () { tsHandlers = null; reject(turnstileError()); }, 25000);
          tsHandlers = {
            ok: function (token) { clearTimeout(timer); tsHandlers = null; resolve(token); },
            bad: function () { clearTimeout(timer); tsHandlers = null; reject(turnstileError()); }
          };
          if (tsId === null) {
            tsBox = document.createElement('div');
            submit.parentNode.insertBefore(tsBox, submit);
            tsId = ts.render(tsBox, {
              sitekey: sitekey,
              execution: 'execute',
              appearance: 'interaction-only',
              callback: function (token) { if (tsHandlers) tsHandlers.ok(token); },
              'error-callback': function () { if (tsHandlers) tsHandlers.bad(); return true; },
              'timeout-callback': function () { if (tsHandlers) tsHandlers.bad(); }
            });
          } else {
            ts.reset(tsId);
          }
          ts.execute(tsId);
        });
      });
    };
    // Load the bot check the first time the visitor starts the form. The cursor that combined.js places in First name
    // after a sign-up link (window.bpAutoFocus) is not a start, so it does not load it.
    var tsAsked = false;
    if (sitekey) form.addEventListener('focusin', function () {
      if (tsAsked || window.bpAutoFocus) return;
      tsAsked = true;
      loadTurnstile().catch(function () { /* tried again on submit */ });
    });

    var say = function (text, kind) {
      msg.textContent = text || '';
      msg.className = 'form-msg' + (kind ? ' is-' + kind : '');
    };
    var setFieldError = function (input, text) {
      var err = document.getElementById(input.id + '-err');
      if (err) err.textContent = text || '';
      if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    };
    var showClosed = function () {
      fields.disabled = true;
      if (closed) { closed.hidden = false; say(''); }
      else say('Sign-ups open shortly. Questions in the meantime? Write to ' + CONTACT + '.');
    };
    var open = function () {
      if (closed) closed.hidden = true;
      fields.disabled = false;
      startedAt = Date.now();
    };

    [nameInput, emailInput].forEach(function (input) {
      input.addEventListener('input', function () { if (input.getAttribute('aria-invalid')) setFieldError(input, ''); });
    });

    // "Did you mean ...?" under the email box: after leaving the box, before the first send, and when the server
    // refuses a domain that has no mail servers. `kept` remembers an address the person chose to keep as typed.
    // Styles: .field-hint in assets/home.css and assets/features.css (the page's own link style and small text).
    var hint = document.createElement('div');
    hint.id = emailInput.id + '-hint';
    hint.className = 'field-hint';
    hint.setAttribute('role', 'status');
    hint.hidden = true;
    var errSpan = document.getElementById(emailInput.id + '-err');
    (errSpan || emailInput).parentNode.insertBefore(hint, errSpan ? errSpan.nextSibling : emailInput.nextSibling);
    var kept = '';
    var shownFor = '';
    var askedFor = '';
    var linkButton = function (text, onClick, quiet) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (quiet) b.className = 'is-quiet';
      b.addEventListener('click', onClick);
      return b;
    };
    var hideHint = function () { hint.hidden = true; hint.textContent = ''; hint.classList.remove('is-asked'); shownFor = ''; };
    var showHint = function (meant) {
      var typed = emailInput.value.trim();
      hint.textContent = '';
      hint.classList.remove('is-asked');
      var line = document.createElement('span');
      line.appendChild(document.createTextNode('Did you mean '));
      // The address may wrap only after its @ (never mid-word, as in "gmail.co / m").
      var s = document.createElement('strong');
      var at = meant.lastIndexOf('@');
      s.appendChild(document.createTextNode(meant.slice(0, at + 1)));
      s.appendChild(document.createElement('wbr'));
      s.appendChild(document.createTextNode(meant.slice(at + 1)));
      line.appendChild(s);
      line.appendChild(document.createTextNode('?'));
      hint.appendChild(line);
      var actions = document.createElement('span');
      actions.className = 'hint-actions';
      actions.appendChild(linkButton('Yes, use it', function () {
        emailInput.value = meant;
        setFieldError(emailInput, '');
        say('');
        hideHint();
        signal({ action: 'typo_fixed', form: form.id });
        emailInput.focus();
      }));
      actions.appendChild(linkButton('No, keep mine', function () { kept = typed; hideHint(); say(''); emailInput.focus(); }, true));
      hint.appendChild(actions);
      hint.hidden = false;
      shownFor = typed;
    };
    var checkTypo = function () {
      var typed = emailInput.value.trim();
      var meant = typed && typed !== kept ? suggestEmail(typed) : null;
      if (meant) showHint(meant); else hideHint();
      return meant;
    };
    // Leaving the box by pressing a button (usually "Get my free beta account"): showing the hint at once would push that
    // button down under the pointer and lose the click. So while a pointer is held down the check waits until it is
    // released; the button's own press has run by then (and shows the hint itself when the address looks mistyped).
    var pointerHeld = false;
    var checkLater = false;
    var lateCheck = function () {
      if (document.activeElement === emailInput) return;          // back in the box: wait for the next blur
      if (!hint.hidden && emailInput.value.trim() === shownFor) return; // already showing (the press asked)
      checkTypo();
    };
    document.addEventListener('pointerdown', function () { pointerHeld = true; }, true);
    var release = function () {
      setTimeout(function () { pointerHeld = false; if (checkLater) { checkLater = false; lateCheck(); } }, 0);
    };
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
    emailInput.addEventListener('blur', function () { if (pointerHeld) checkLater = true; else checkTypo(); });
    emailInput.addEventListener('input', function () { if (!hint.hidden && emailInput.value.trim() !== shownFor) hideHint(); });

    var finish = function (status, email, quiet, body) {
      var panel = form.parentElement;
      if (panel.classList.contains('form-panel') || panel.classList.contains('join-panel')) panel.style.minHeight = panel.getBoundingClientRect().height + 'px'; // keep the panel the same height, so nothing below jumps
      form.hidden = true;
      if (status === 'already_confirmed' && testerReady(body)) {
        doneTitle.textContent = 'Your beta account is ready.';
        doneText.textContent = 'Sign in with ' + email + ' (Google, LinkedIn, or an emailed sign-in link). We also emailed you the address.';
        appendLink(doneText, body.tester.signInUrl, 'Open Briopost');
        appendGuide(doneText);
      } else if (status === 'already_confirmed') {
        doneTitle.textContent = 'You’ve already signed up.';
        doneText.textContent = asTester() ? 'Nothing else to do. We’ll email you about your beta account shortly.' : 'Nothing else to do. We send beta invitations in small groups, and we’ll email you about yours.';
      } else {
        doneTitle.textContent = 'Check your inbox.';
        doneText.textContent = '';
        doneText.appendChild(document.createTextNode('We sent a link to '));
        var strong = document.createElement('span');
        strong.className = 'copyable';
        strong.textContent = email;
        doneText.appendChild(strong);
        doneText.appendChild(document.createTextNode(asTester()
          ? '. Click it to confirm your email, and your beta account is ready.'
          : full
            ? '. Click it to confirm your email. You’ll then be on the waiting list, and we’ll email you as soon as a place opens.'
            : '. Click it to confirm your email.'));
        // A way out for a mistyped address or a missing email. The server sends a new link at most once every 10 minutes.
        var help = document.createElement('span');
        help.style.display = 'block';
        help.style.marginTop = '14px';
        help.style.fontSize = '.95em';
        var again = document.createElement('button');
        again.type = 'button';
        again.textContent = 'Wrong address? Use a different one';
        again.style.cssText = 'display:inline;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;text-decoration:underline;text-underline-offset:3px;cursor:pointer';
        again.addEventListener('click', function () { homeForms.forEach(function (f) { f.reset(f.finish === finish); }); });
        help.appendChild(again);
        help.appendChild(document.createElement('br'));
        help.appendChild(document.createTextNode('Didn’t get it? Check your spam folder, or write to '));
        var mail = document.createElement('a');
        mail.href = 'mailto:' + CONTACT;
        mail.textContent = CONTACT;
        help.appendChild(mail);
        help.appendChild(document.createTextNode('.'));
        doneText.appendChild(help);
      }
      done.hidden = false;
      if (!quiet) { doneTitle.focus(); if (doneTitle.scrollIntoView) doneTitle.scrollIntoView({ block: 'center', behavior: 'instant' }); }
    };

    // Back to the empty form (after "Wrong address? Use a different one").
    var reset = function (focus) {
      var panel = form.parentElement;
      panel.style.minHeight = '';
      done.hidden = true;
      doneText.textContent = '';
      form.hidden = false;
      emailInput.value = '';
      say('');
      hideHint();
      kept = '';
      askedFor = '';
      startedAt = Date.now();
      if (focus) emailInput.focus();
    };

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (busy || fields.disabled) return;
      var firstName = nameInput.value.trim();
      var email = emailInput.value.trim();
      var problems = [];
      var firstProblem = '';
      var flag = function (input, text) { setFieldError(input, text); problems.push(input); if (!firstProblem) firstProblem = text; };
      setFieldError(nameInput, '');
      setFieldError(emailInput, '');
      if (!firstName) flag(nameInput, 'Please enter your first name.');
      else if (firstName.length > 60) flag(nameInput, 'Please keep your first name under 60 characters.');
      if (!email) flag(emailInput, 'Please enter your email address.');
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) flag(emailInput, 'Please check your email address. It should look like name@example.com.');
      if (problems.length) {
        signal({ action: 'error', form: form.id, reason: 'validation' });
        say(problems.length === 1 ? firstProblem : 'Please add your first name and email address.', 'error');
        problems[0].focus();
        return;
      }
      // A likely typo stops the first press once, with the suggestion showing. Pressing again sends the address as typed.
      // (Clicking the button also leaves the email box, which shows the hint a moment earlier; `askedFor` is set only
      // here, so that doesn't count as the first press.)
      if (email !== kept && email !== askedFor && checkTypo()) {
        askedFor = email;
        signal({ action: 'error', form: form.id, reason: 'typo_suggested' });
        // A friendly question, not an error: no red message, the suggestion is highlighted and gets the focus.
        say('');
        hint.classList.add('is-asked');
        var firstChoice = hint.querySelector('button');
        if (firstChoice) firstChoice.focus(); else emailInput.focus();
        return;
      }
      if (email === askedFor) kept = email;

      busy = true;
      submit.disabled = true;
      submit.setAttribute('aria-busy', 'true');
      submit.textContent = 'Saving…';
      say('Sending…');

      getToken().then(function (token) {
        return postJSON(api, '/join', {
          firstName: firstName,
          email: email,
          role: roleInput ? (roleInput.value || '') : '',
          source: source,
          invite: invite || undefined,
          website: honeypot.value,
          startedAt: startedAt,
          turnstileToken: token || undefined
        }, 15000);
      }).then(function (r) {
        var body = r.body || {};
        if (r.http === 200 && body.ok && (body.status === 'check_email' || body.status === 'already_confirmed')) {
          // Close every home-page form, so nobody is offered a second sign-up after "Check your inbox."
          homeForms.forEach(function (f) { if (f.finish !== finish) f.finish(body.status, email, true, body); });
          forgetInvite(); // the code is single-use
          finish(body.status, email, false, body);
          signal({ action: 'joined', form: form.id, status: body.status });
          return;
        }
        signal({ action: 'error', form: form.id, reason: r.http === 503 ? 'closed' : r.http === 429 ? 'rate_limited' : r.http === 400 ? 'rejected' : 'server_' + r.http });
        if (r.http === 503) {
          showClosed();
          say(serverText(body, 'Sign-ups open shortly.'), 'error');
          return;
        }
        if (r.http === 429) { say(serverText(body, 'Too many tries. Please wait a few minutes.'), 'error'); return; }
        if (r.http === 400) {
          // The server found no mail service for the address's domain and may name the address the person meant: then a
          // short message here and the suggestion (with its two choices) under the email box, rather than saying it twice.
          if (typeof body.suggestion === 'string' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(body.suggestion) && body.suggestion.length <= 254) {
            say('That address can’t receive email. Please check it for a typo.', 'error');
            showHint(body.suggestion);
            hint.classList.add('is-asked');
            return;
          }
          say(serverText(body, 'Please check your first name and email address.'), 'error');
          return;
        }
        say('Something went wrong on our side. Please try again in a moment, or write to ' + CONTACT + '.', 'error');
      }).catch(function (err) {
        if (err && err.turnstile) {
          signal({ action: 'error', form: form.id, reason: 'turnstile' });
          say('We couldn’t check that you’re a person. Please reload the page and try again, or write to ' + CONTACT + '.', 'error');
          return;
        }
        signal({ action: 'error', form: form.id, reason: 'network' });
        say('We couldn’t reach the sign-up service. Please check your connection and try again, or write to ' + CONTACT + '.', 'error');
      }).finally(function () {
        busy = false;
        submit.disabled = false;
        submit.removeAttribute('aria-busy');
        submit.innerHTML = submitHTML; // the page's own fixed label and arrow icon, never server text
      });
    });

    return { api: api, open: open, closed: showClosed, finish: finish, invited: invited, waiting: waiting, reset: reset };
  }

  var homeForms = ['hw', 'wl'].map(setupForm).filter(Boolean);
  if (homeForms.length) {
    // Ask the API whether sign-ups are open. Until it answers yes, the forms stay disabled.
    call(homeForms[0].api, '/status', { method: 'GET' }, 8000).then(function (r) {
      var isOpen = r.http === 200 && r.body && r.body.open === true;
      openBeta = isOpen && r.body.openBeta === true;
      full = isOpen && r.body.full === true;
      homeForms.forEach(function (f) {
        if (!isOpen) { f.closed(); return; }
        f.open();
        if (full) f.waiting(); else if (openBeta && !testerLink) f.invited();
      });
    }).catch(function () { homeForms.forEach(function (f) { f.closed(); }); });
  }

  // ---------- Confirm and unsubscribe pages ----------
  var card = document.querySelector('[data-waitlist-action]');
  if (card) {
    var action = card.getAttribute('data-waitlist-action');
    var actionApi = card.getAttribute('data-api');
    var button = card.querySelector('button');
    var out = card.querySelector('.form-msg');
    var after = card.querySelector('[data-after]');
    var token = '';
    try { token = (new URLSearchParams(location.search).get('token') || '').trim(); } catch (e) { token = ''; }
    var label = button.textContent;
    var heading = card.querySelector('h1');
    var lead = card.querySelector('.lead');
    // After it worked, the heading and the line under it say what happened (go-live trial run, 22 Nov 2026: a tester
    // read "We send beta invitations in small groups" right above "Your Briopost beta account is ready").
    var settle = function (title) {
      if (heading && title) heading.textContent = title;
      if (lead) lead.hidden = true;
    };
    var texts = action === 'confirm' ? {
      confirmed: ['ok', 'You’re confirmed. Thank you! We send beta invitations in small groups, and we’ll email you about yours.'],
      already_confirmed: ['ok', 'You’re already confirmed. Nothing else to do.'],
      invalid: ['error', 'This link has expired or was replaced by a newer one. Sign up again on the home page to get a fresh link.']
    } : {
      unsubscribed: ['ok', 'You’re unsubscribed. We won’t send you beta emails again.'],
      invalid: ['error', 'This link doesn’t work any more. If you still get our emails, write to ' + CONTACT + ' and we’ll remove you.']
    };
    var show = function (kind, text) {
      out.textContent = text;
      out.className = 'form-msg' + (kind ? ' is-' + kind : '');
    };

    if (!/^\S{8,400}$/.test(token)) {
      signal({ action: 'link_error', page: action, reason: 'missing_code' });
      button.hidden = true;
      show('error', 'This link is missing its code. Please open the link straight from your email' + (action === 'confirm' ? ', or sign up again on the home page.' : ', or write to ' + CONTACT + '.'));
      if (after) after.hidden = false;
    } else {
      button.addEventListener('click', function () {
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        button.textContent = action === 'confirm' ? 'Confirming…' : 'Unsubscribing…';
        show('', '');
        postJSON(actionApi, '/' + action, { token: token }, 15000).then(function (r) {
          var body = r.body || {};
          var status = body.status || (r.http === 400 ? 'invalid' : '');
          if (texts[status] && (body.ok || status === 'invalid')) {
            if (status === 'invalid') signal({ action: 'link_error', page: action, reason: 'invalid_link' });
            else signal({ action: action === 'confirm' ? 'confirmed' : 'unsubscribed', status: status });
            if (action === 'confirm' && body.ok && body.tester) {
              // A tester link: the test account is ready (or, if setting it up failed, the Briopost team was told and will add it).
              if (testerReady(body)) {
                settle('You’re in.');
                show('ok', 'Your Briopost beta account is ready. Sign in with the email address you used (Google, LinkedIn, or an emailed sign-in link). We also emailed you the address.');
                appendLink(out, body.tester.signInUrl, 'Open Briopost');
                appendGuide(out);
              } else if (body.tester.status === 'list_full') {
                // The beta testers list is full (100 places): they stay on the list for the next opening.
                settle('You’re on the list.');
                show('ok', 'We’ve reached the maximum number of beta testers for now. You’re on the list, and we’ll email you as soon as a place opens.');
              } else if (body.tester.status === 'already_has_account') {
                // Confirmed again by someone whose beta account already exists.
                settle('You already have an account.');
                show('ok', 'You already have a Briopost account. Sign in at my.briopost.com with the email address you used (Google, LinkedIn, or an emailed sign-in link).');
                appendLink(out, body.tester.signInUrl, 'Sign in to Briopost');
              } else {
                // "failed" (the Briopost team was told and will add the account) or a status this page doesn't know yet.
                settle('You’re confirmed.');
                show('ok', 'We’re setting up your beta account and will email you the sign-in address shortly. If you don’t hear from us within a day, write to ' + CONTACT + '.');
              }
            } else {
              if (status !== 'invalid') settle(action === 'confirm' ? 'You’re confirmed.' : 'You’re unsubscribed.');
              show(texts[status][0], texts[status][1]);
            }
            button.hidden = true;
            if (after) after.hidden = false;
            return;
          }
          signal({ action: 'link_error', page: action, reason: r.http === 429 ? 'rate_limited' : 'server_' + r.http });
          if (r.http === 429) { show('error', serverText(body, 'Too many tries. Please wait a few minutes.')); return; }
          show('error', 'Something went wrong on our side. Please try again in a moment, or write to ' + CONTACT + '.');
        }).catch(function () {
          signal({ action: 'link_error', page: action, reason: 'network' });
          show('error', 'We couldn’t reach Briopost. Please check your connection and try again.');
        }).finally(function () {
          button.disabled = false;
          button.removeAttribute('aria-busy');
          button.textContent = label;
        });
      });
    }
  }
})();
