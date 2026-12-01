import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
const root=process.cwd();
const fail=m=>{throw new Error(m)};
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.name==='.git'||e.name==='node_modules'?[]:e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]);}
const read=f=>readFileSync(f,'utf8');
// Folders that hold tools and page parts, not pages: scripts/ (link-card.html) and partials/ (header, footer).
const NOT_PAGES=/[\\/](?:scripts|partials)[\\/]/;
// Pages the shared header and footer already link to, built by later work. Until a page exists, a link to it is a
// warning (listed at the end), not a failure; once it exists it is checked like every other page.
const PLANNED=new Set(['/linkedin-carousel-templates/','/linkedin-carousel-maker/','/how-to-make-a-linkedin-carousel/',
  '/linkedin-carousel-size/','/linkedin-post-generator/','/linkedin-content-calendar/','/linkedin-post-approval/',
  '/for/consultants-and-coaches/','/for/founders-and-business-owners/','/for/marketers-and-agencies/','/for/job-seekers/',
  '/free-tools/','/free-tools/linkedin-post-formatter/','/free-tools/linkedin-carousel-size-checker/',
  '/how-to-choose-a-linkedin-carousel-tool/']);
const plannedMissing=new Set();

// 0. Shared page parts: every hand-written page carries the current header, footer and no-JavaScript sample.
try{execFileSync(process.execPath,[join(root,'scripts','build-pages.mjs'),'--check'],{stdio:'inherit'});}
catch(e){fail('Shared page parts are out of date or missing: run node scripts/build-pages.mjs');}

// 1. Every page, stylesheet and script: no private paths, every local reference exists, scripts parse.
for(const file of files(root)){
  if(/\.(html|css|js)$/.test(file)){
    const text=read(file);
    if(/C:[\\/]+Users[\\/]|127\.0\.0\.1|localhost/i.test(text))fail('Private/local text found in '+file);
    let refs=[];
    if(file.endsWith('.html')){
      refs=[...text.matchAll(/(?:src|href)="([^"#]+)(?:#[^"]*)?"/g)].map(m=>m[1]);
      for(const m of text.matchAll(/srcset="([^"]+)"/g))refs.push(...m[1].split(',').map(s=>s.trim().split(/\s+/)[0]).filter(Boolean));
      // Pages load exactly one outside script tag: the Cloudflare Web Analytics beacon (no cookies). Google Analytics is
      // loaded only by assets/analytics.js, and only once its Measurement ID is filled in (see README).
      // Every other outside stylesheet, script, font or frame fails the check.
      if(!NOT_PAGES.test(file)&&!text.includes('static.cloudflareinsights.com/beacon.min.js'))fail('Cloudflare Web Analytics beacon missing in '+file);
      for(const m of text.matchAll(/<(?:script|link|iframe|img)\b[^>]*?(?:src|href)="(https?:[^"]+)"/g)){
        const tag=m[0];
        if(/rel="canonical"/.test(tag))continue;
        if(/rel="preconnect"/.test(tag)&&m[1]==='https://app.briopost.com')continue; // the waitlist API the page already calls
        if(m[1]==='https://static.cloudflareinsights.com/beacon.min.js')continue;
        fail('Third-party request '+m[1]+' in '+file);
      }
    }else if(file.endsWith('.css')){
      refs=[...text.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)].map(m=>m[1]);
      if(/@import|fonts\.googleapis|fonts\.gstatic/.test(text))fail('Outside font or stylesheet in '+file);
    }
    for(const ref of refs){if(/^(?:https?:|data:|mailto:|#)/.test(ref)||ref==='/')continue;const target=ref.startsWith('/')?join(root,ref.split('?')[0]):resolve(dirname(file),ref.split('?')[0]);if(!existsSync(target)){const path=ref.split('?')[0];if(PLANNED.has(path)){plannedMissing.add(path);continue;}fail('Missing asset: '+ref+' in '+file);}}
    if(file.endsWith('.js'))execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
  }
}

// 1a. Structured data Google would reject. A SoftwareApplication needs a price (offers) and real star ratings or
// reviews (aggregateRating or review), or Google's rich results test reports an error (Ahrefs, 2026-11-23, 9 pages).
for(const file of files(root)){
  if(!file.endsWith('.html')||NOT_PAGES.test(file))continue;
  for(const m of read(file).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    let data;try{data=JSON.parse(m[1]);}catch(e){fail('Structured data is not valid JSON in '+file);}
    const nodes=[];const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){nodes.push(v);Object.values(v).forEach(walk);}};walk(data);
    for(const n of nodes){
      const types=[].concat(n['@type']||[]);
      if(types.some(t=>/^(SoftwareApplication|WebApplication|MobileApplication)$/.test(t))&&!(n.offers&&(n.aggregateRating||n.review)))
        fail(file+': '+types.join('/')+' needs offers plus aggregateRating or review (real ones only), or remove it');
    }
  }
}

// 1b. Email addresses. briopost.com runs Cloudflare's Email Address Obfuscation, which turns every address it finds in
// page text or a mailto link into a /cdn-cgi/l/email-protection link. Crawlers (Ahrefs, 2026-11-23) report that link as
// broken on every page. Any address shown on a page must sit between <!--email_off--> and <!--/email_off-->, which
// Cloudflare leaves alone. The <head> (meta descriptions) and <script> blocks (JSON-LD) are not rewritten, so skip them.
for(const file of files(root)){
  if(!file.endsWith('.html')||/[\\/]scripts[\\/]/.test(file))continue;
  let text=read(file);
  const head=text.indexOf('</head>');
  if(head>=0)text=text.slice(head);
  text=text.replace(/<script\b[\s\S]*?<\/script>/g,'').replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g,'');
  const m=text.match(/mailto:|[a-z0-9.+-]+@[a-z0-9-]+\.[a-z]{2,}/i);
  if(m)fail('Email address "'+m[0]+'" outside <!--email_off--> ... <!--/email_off--> in '+file+' (Cloudflare would turn it into a broken /cdn-cgi/l/email-protection link)');
}

// 2. Home page.
const home=read('index.html');
if(!home.includes('id="hero-title"'))fail('Unexpected homepage: hero headline missing');
// The redesign (2026-11-19) has one sign-up form, at the foot of the page (#join, wrapped in #waitlist so the many
// /#waitlist links keep working); the opening links to it instead of carrying a second form.
for(const id of ['how','faq','plans','features','join','waitlist','wl-form','wl-fields','wl-name','wl-email','wl-role','wl-website','wl-msg','wl-done','wl-done-title','wl-done-text'])if(!home.includes('id="'+id+'"'))fail('Home page is missing #'+id);
if((home.match(/data-api="https:\/\/app\.briopost\.com\/api\/waitlist"/g)||[]).length!==1)fail('The home page sign-up form (#waitlist) must point at https://app.briopost.com/api/waitlist, once');
// AI assistants: llms.txt exists and the home page announces it; FAQ answers are in the structured data.
if(!existsSync('llms.txt'))fail('Missing llms.txt');
if(!home.includes('href="llms.txt"'))fail('Home page must link llms.txt');
if(!home.includes('"FAQPage"'))fail('Home page is missing FAQPage structured data');
if(!/property="og:image" content="https:\/\/briopost\.com\/assets\/[^"]+"/.test(home))fail('Open Graph image tag missing');
if(/colours|authoris/i.test(home))fail('Use U.S. spelling on the home page');

// 3. The home page shows the real product: the opening's sample carousel (rendered as HTML, readable without
// JavaScript) and real studio screenshots in the film poster, plus real design covers in "Make it yours".
if(!/class="bp-slide"/.test(home))fail('Home page opening is missing the sample carousel slides');
for(const id of ['brand']){
  const at=home.indexOf('id="'+id+'"');
  const section=at<0?'':home.slice(at,home.indexOf('</section>',at));
  if(!section.includes('<img '))fail('#'+id+' has no real design pictures');
}
if(!existsSync('features/index.html'))fail('Missing the features page (/features/)');

// 4. Waitlist pages: present, not indexed, pointed at the live API.
for(const p of ['waitlist/confirm/index.html','waitlist/unsubscribe/index.html']){
  if(!existsSync(p))fail('Missing '+p);
  const t=read(p);
  if(!/<meta name="robots" content="noindex/.test(t))fail(p+' must be noindex');
  if(!t.includes('data-api="https://app.briopost.com/api/waitlist"'))fail(p+' must point at https://app.briopost.com/api/waitlist');
}

// 5. robots.txt and sitemap.xml.
if(!existsSync('robots.txt')||!/Disallow: \/waitlist\//.test(read('robots.txt'))||!/Sitemap: https:\/\/briopost\.com\/sitemap\.xml/.test(read('robots.txt')))fail('robots.txt must disallow /waitlist/ and name the sitemap');
if(!existsSync('sitemap.xml'))fail('Missing sitemap.xml');
const locs=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
if(!locs.length)fail('sitemap.xml lists no pages');
for(const loc of locs){
  const m=loc.match(/^https:\/\/briopost\.com\/(.*)$/);
  if(!m)fail('Sitemap URL must be absolute https://briopost.com: '+loc);
  if(!existsSync(join(m[1],'index.html')))fail('Sitemap URL has no page: '+loc);
}

// 6. Search engines, link previews and Google Analytics, on every page.
// The four legal pages are generated by docs/legal/build_legal.py in the app repo. Until its template emits the
// analytics line, lang="en-US", the Open Graph / Twitter tags and BreadcrumbList, those gaps are warnings for these
// pages only (listed at the end); everything else about them is checked like any other page.
const GENERATED=new Set(['privacy/index.html','terms/index.html','email-policy/index.html','contact/index.html']);
const warnings=[];
const ANALYTICS_TAG='<script src="/assets/analytics.js" defer></script>';
const SITE='https://briopost.com/';
const rel=f=>f.slice(root.length+1).split('\\').join('/');
const pages=files(root).filter(f=>f.endsWith('.html')&&!NOT_PAGES.test(f)).map(f=>({file:rel(f),text:read(f)}));
const sitemap=read('sitemap.xml');
const sitemapUrls=new Set(locs);
const meta=(t,attr,name)=>{const m=t.match(new RegExp('<meta\\s+'+attr+'="'+name.replace(/[.:]/g,'\\$&')+'"\\s+content="([^"]*)"'));return m?m[1].trim():'';};
const seenTitles=new Map(),seenDescs=new Map();
if(!existsSync('404.html'))fail('Missing 404.html (GitHub Pages shows it for missing addresses)');
for(const {file,text} of pages){
  const gen=GENERATED.has(file);
  const pending=what=>{if(gen)warnings.push(file+': '+what+' (waiting for the legal-page generator)');else fail(file+': '+what);};
  const noindex=/noindex/i.test(meta(text,'name','robots'));
  const url=SITE+file.replace(/index\.html$/,'');
  // Every page, indexed or not.
  if(!text.includes(ANALYTICS_TAG))pending('missing '+ANALYTICS_TAG);
  if(!/<html lang="en-US">/.test(text))pending('needs <html lang="en-US">');
  if((text.match(/<h1[\s>]/g)||[]).length!==1)fail(file+' must have exactly one <h1>');
  let last=0;
  for(const m of text.matchAll(/<h([1-6])[\s>]/g)){const lvl=+m[1];if(last&&lvl>last+1)fail(file+': heading <h'+lvl+'> skips a level after <h'+last+'>');last=lvl;}
  for(const m of text.matchAll(/<img\b[^>]*>/g)){
    if(!/\salt="/.test(m[0]))fail(file+': image without alt text: '+m[0].slice(0,80));
    if(!/\swidth="\d+"/.test(m[0])||!/\sheight="\d+"/.test(m[0]))fail(file+': image without width and height: '+m[0].slice(0,80));
  }
  if(!meta(text,'name','theme-color'))fail(file+' is missing theme-color');
  for(const m of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    try{JSON.parse(m[1]);}catch(e){fail(file+': structured data (JSON-LD) does not parse: '+e.message);}
  }
  // Links never pass through a redirect (no http:// or www. forms of briopost.com), and visitors never see a link to
  // the owner's studio (app.briopost.com); sign-in links go to https://my.briopost.com.
  for(const m of text.matchAll(/<a\b[^>]*href="([^"]+)"/g)){
    if(/^http:\/\/(?:www\.)?briopost\.com|^https?:\/\/www\.briopost\.com/i.test(m[1]))fail(file+': link through a redirect: '+m[1]);
    if(/^https?:\/\/app\.briopost\.com/i.test(m[1]))fail(file+': visitors must not see a link to app.briopost.com: '+m[1]);
  }
  // Structured data that schema.org validates: a WebPage's primaryImageOfPage is an ImageObject, not a bare address.
  for(const m of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    let data;try{data=JSON.parse(m[1]);}catch(e){continue;}
    const walk=n=>{if(Array.isArray(n))return n.forEach(walk);if(!n||typeof n!=='object')return;
      if(typeof n.primaryImageOfPage==='string')fail(file+': primaryImageOfPage must be an ImageObject, not a plain address');
      if(n['@type']==='ImageObject'&&!n.url&&!n.contentUrl)fail(file+': ImageObject without url');
      Object.values(n).forEach(walk);};
    walk(data);
  }
  // FAQPage structured data repeats the visible questions and answers (<details><summary>Q</summary><p>A</p>) word for word.
  for(const m of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    let data;try{data=JSON.parse(m[1]);}catch(e){continue;}
    const nodes=[].concat(data['@graph']||data).filter(n=>n&&n['@type']==='FAQPage');
    if(!nodes.length)continue;
    const plain=h=>h.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
    const shown=[...text.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map(d=>[plain(d[1]),plain(d[2])]);
    const listed=nodes.flatMap(n=>n.mainEntity||[]).map(q=>[String(q.name||'').trim(),String((q.acceptedAnswer||{}).text||'').trim()]);
    if(JSON.stringify(shown)!==JSON.stringify(listed))fail(file+': the FAQPage structured data must match the visible FAQ word for word, in the same order');
  }
  if(/\bAndrew\b|\bAvery\b/.test(text))fail(file+': public pages never name the owner; say Briopost LLC or the Briopost team');
  if(/\b(?:colour|authoris|organis|centre|catalogue|licence|behaviour|favourite)/i.test(text))fail(file+': use U.S. spelling');
  if(noindex){
    if(sitemapUrls.has(url))fail(file+' is noindex but listed in sitemap.xml');
    continue;
  }
  if(file==='404.html')fail('404.html must be noindex');
  // Indexed pages.
  const title=((text.match(/<title>([^<]*)<\/title>/)||[])[1]||'').trim();
  const desc=meta(text,'name','description');
  if(!title)fail(file+' has no <title>');
  if(!desc)fail(file+' has no meta description');
  // Ahrefs rules (site audit 2026-11-16): descriptions of about 110 to 160 characters, so search results show them whole.
  if(desc&&(desc.length<110||desc.length>160))fail(file+': meta description is '+desc.length+' characters; keep it between 110 and 160');
  if(seenTitles.has(title))fail(file+' repeats the title of '+seenTitles.get(title));
  if(seenDescs.has(desc))fail(file+' repeats the description of '+seenDescs.get(desc));
  seenTitles.set(title,file);seenDescs.set(desc,file);
  const canonical=(text.match(/<link rel="canonical" href="([^"]+)">/)||[])[1];
  if(canonical!==url)fail(file+': canonical must be '+url+' (found '+canonical+')');
  if(!sitemapUrls.has(url))fail(file+' is indexable but missing from sitemap.xml ('+url+')');
  for(const p of ['og:type','og:title','og:description','og:url','og:image'])if(!meta(text,'property',p))pending('missing '+p);
  const ogUrl=meta(text,'property','og:url');
  if(ogUrl&&ogUrl!==url)fail(file+': og:url must be '+url);
  if(!meta(text,'name','twitter:card'))pending('missing twitter:card');
  if(file!=='index.html'&&!text.includes('"BreadcrumbList"'))pending('missing BreadcrumbList structured data');
}
// sitemap.xml: each page has a valid <lastmod>, not older than the page's own "Last updated" date.
for(const m of sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]*)<\/lastmod>)?\s*<\/url>/g)){
  const loc=m[1],lastmod=m[2]||'';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(lastmod))fail('sitemap.xml: '+loc+' needs <lastmod>YYYY-MM-DD</lastmod>');
  const updated=read(join(loc.slice(SITE.length),'index.html')).match(/Last updated ([A-Z][a-z]+ \d{1,2}, \d{4})/);
  if(updated){
    const iso=new Date(updated[1]+' 12:00 UTC').toISOString().slice(0,10);
    if(lastmod<iso)fail('sitemap.xml: lastmod for '+loc+' ('+lastmod+') is older than the page ("Last updated" '+iso+')');
  }
}
// sitemap.xml lastmod keeps up with git: no page's index.html may have a commit (or, locally, an uncommitted change)
// dated after its <lastmod>. Commit dates are the committer's local date (git %cs); CI needs the full history
// (actions/checkout with fetch-depth: 0).
{
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  let inGit=false;
  try{inGit=git(['rev-parse','--is-inside-work-tree'])==='true';}catch(e){}
  if(!inGit)warnings.push('sitemap.xml lastmod not compared with git (no git history here)');
  else{
    if(git(['rev-parse','--is-shallow-repository'])==='true')fail('sitemap.xml lastmod check needs the full git history (in CI: actions/checkout with fetch-depth: 0)');
    const d=new Date(),today=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    const changed=new Set(git(['status','--porcelain','--untracked-files=all']).split('\n').filter(Boolean).map(l=>l.slice(3).replace(/^.* -> /,'').replace(/^"|"$/g,'')));
    for(const m of sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>\s*<\/url>/g)){
      const page=m[1].slice(SITE.length)+'index.html',lastmod=m[2];
      const date=changed.has(page)?today:git(['log','-1','--format=%cs','--',page]);
      if(date&&date>lastmod)fail('sitemap.xml: '+m[1]+' has lastmod '+lastmod+' but '+page+' changed on '+date+(changed.has(page)?' (uncommitted change)':'')+'; set <lastmod>'+date+'</lastmod>');
    }
  }
}
// Google Analytics: one file, an empty or well-formed Measurement ID, and no other script loads Google.
const analytics=read('assets/analytics.js');
const gaId=(analytics.match(/const GA_MEASUREMENT_ID = "([^"]*)";/)||[])[1];
if(gaId===undefined)fail('assets/analytics.js must keep the line: const GA_MEASUREMENT_ID = "";');
if(gaId&&!/^G-[A-Z0-9]{4,20}$/.test(gaId))fail('GA_MEASUREMENT_ID must be empty or look like G-XXXXXXXXXX (found '+gaId+')');
for(const f of files(root).filter(f=>f.endsWith('.js')&&!f.endsWith('analytics.js')))if(/googletagmanager|google-analytics/.test(read(f)))fail('Only assets/analytics.js may load Google Analytics: '+rel(f));
// Private query fields (a beta tester's ?invite= code, ?token=, an email, anything unknown) never reach Google Analytics,
// and waitlist.js takes the invite out of the address bar: scripts/test-analytics-privacy.mjs runs both files in a VM.
try{execFileSync(process.execPath,[join(root,'scripts','test-analytics-privacy.mjs')],{stdio:'inherit'});}
catch(e){fail('Analytics privacy test failed (see above)');}
// The visit counter sends only the path, the referring host and ?ref=; it never reads the invite or token.
if(/invite|token|location\.(?:href|search)/.test(read('assets/visit.js').replace("new URLSearchParams(location.search).get('ref')",'')))fail('assets/visit.js must send only the path, referring host and ?ref=');
// Web app manifest and IndexNow key.
let manifest;
try{manifest=JSON.parse(read('site.webmanifest'));}catch(e){fail('site.webmanifest is missing or does not parse: '+e.message);}
for(const icon of manifest.icons||[])if(!existsSync(join(root,icon.src)))fail('site.webmanifest icon missing: '+icon.src);
const keyFiles=readdirSync(root).filter(f=>/^[0-9a-f]{32}\.txt$/.test(f));
if(keyFiles.length!==1||read(keyFiles[0]).trim()+'.txt'!==keyFiles[0])fail('Expected one IndexNow key file <key>.txt at the site root, containing its own key');

// Every content page ends at a sign-up action (README "To add a page", step 2; UX audit 2026-11-30, finding 9): a
// visitor who leaves the home page for a guide, tool or profession page always has a way to join near the end.
// Pages without the shared header (the legal pages) and the pages whose job is something else are left out.
const NO_JOIN=new Set(['404.html','film/index.html','beta/index.html','waitlist/confirm/index.html','waitlist/unsubscribe/index.html']);
const JOIN=/href="(?:\/)?#(?:waitlist|join)"|class="wl-form"/g;
for(const {file,text} of pages){
  if(NO_JOIN.has(file)||GENERATED.has(file)||!text.includes('<!--HEADER-->'))continue;
  const start=text.indexOf('<main'),end=text.indexOf('</main>');
  if(start<0||end<0)continue;
  const main=text.slice(start,end);
  let last=-1;for(const m of main.matchAll(JOIN))last=m.index;
  if(last<0)fail(file+' has no sign-up action in <main> (a link to /#waitlist or a wl-form)');
  if(last<main.length*0.6)fail(file+' has no sign-up action near the end of <main>: add a "Become a beta tester" link to /#waitlist after the last section');
}

// "Did you mean ...@gmail.com?" rules in assets/waitlist.js (a copy of the app repo's shared/emailTypo.ts): run the
// script in a bare sandbox and test the suggestions, including the gmsil.com typo that started it (2026-11-30).
{
  const vm=await import('node:vm');
  const noop=()=>{};
  const doc={getElementById:()=>null,querySelector:()=>null,addEventListener:noop,dispatchEvent:noop,createElement:()=>({}),head:{appendChild:noop}};
  const win={};
  const sandbox={window:win,document:doc,location:{search:'',pathname:'/',hash:''},history:{},sessionStorage:{getItem:()=>null,setItem:noop,removeItem:noop},
    URLSearchParams,CustomEvent:function(){},setTimeout,clearTimeout,fetch:()=>Promise.reject(new Error('no network in checks')),console};
  vm.runInNewContext(read(join(root,'assets','waitlist.js')),sandbox);
  const suggest=win.briopostSuggestEmail;
  if(typeof suggest!=='function')fail('assets/waitlist.js no longer exposes briopostSuggestEmail');
  const cases={'sam@gmsil.com':'sam@gmail.com','sam@gmial.com':'sam@gmail.com','sam@gmail.con':'sam@gmail.com','sam@gmail.co':'sam@gmail.com',
    'sam@hotmial.com':'sam@hotmail.com','sam@yaho.com':'sam@yahoo.com','sam@outlok.con':'sam@outlook.com','sam@aol.con':'sam@aol.com',
    'sam@acme.con':'sam@acme.com','sam@acme.ogr':'sam@acme.org','sam@gmail.com':null,'sam@acme.com':null,'sam@ge.com':null,
    'sam@msc.com':null,'sam@cloud.com':null,'sam@hotmail.fr':null,'sam@startup.co':null,'sam@gmail':null,'':null};
  for(const [typed,meant] of Object.entries(cases)){
    const got=suggest(typed);
    if(got!==meant)fail('Email typo check: '+JSON.stringify(typed)+' gave '+JSON.stringify(got)+', expected '+JSON.stringify(meant));
  }
  console.log('Email typo suggestions passed ('+Object.keys(cases).length+' cases).');
}

for(const p of plannedMissing)warnings.push('link to '+p+' (planned page, not built yet)');
if(warnings.length){
  console.log('Warnings (not failures):');
  for(const w of warnings)console.log('  - '+w);
}
console.log('Website checks passed.');
