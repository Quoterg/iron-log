/**
 * Content-Security-Policy of the app (docs/SECURITY-REVIEW.md, S2), added to production builds by
 * vite.config.ts. GitHub Pages can't send headers, so it's a meta tag — frame-ancestors can't be
 * set that way (accepted residual risk, see the review). Widen only for a proven need; csp.test.ts
 * and e2e/csp.spec.ts guard it.
 */
/**
 * Theme boot (M29), written inline in index.html's head after the theme-color metas and before the
 * stylesheet, so the theme (and the browser bar colour for an explicit choice) is set before first
 * paint: the saved choice (Settings → Utseende), else the phone's setting. Allowed by its hash only —
 * change index.html, THEME_BOOT and THEME_BOOT_HASH together (csp.test.ts checks all three match).
 */
export const THEME_BOOT =
  "(function(){var t;try{t=localStorage.getItem('iron-log-theme')}catch(e){}var n=t==='night'||(t!=='day'&&!!window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);var d=document;d.documentElement.setAttribute('data-theme',n?'night':'day');if(t){var m=d.querySelectorAll('meta[name=theme-color]');for(var i=0;i<m.length;i++)m[i].content=n?'#050912':'#eef1f8'}})()";
export const THEME_BOOT_HASH = 'sha256-ZzWIPloZstWYQUZEE8v25Jxi35qSfD4R0pv8JbS4eQk=';

/**
 * Instant start (M79), written inline after <div id="app">: shows the diary as last seen
 * (lib/snapshot.ts) before the app's code loads. Only this build's snapshot, only today's food, and
 * not when a shortcut or a sheet is being opened. A tap on it is kept and done once the app runs
 * (main.tsx); a checkbox isn't ticked until then, since nothing is logged yet. The HTML is the app's own, and the policy above blocks scripts in it either way. Same
 * rule as THEME_BOOT: change index.html, this and the hash together.
 */
export const SNAP_BOOT =
  "(function(){try{if(location.search||(history.state||{}).depth)return;var d=document,a=d.getElementById('app'),s=JSON.parse(localStorage.getItem('iron-log-snap')),n=new Date();if(!s||s.v!==d.querySelector('script[type=module]').getAttribute('src'))return;a.innerHTML=s.h;d.documentElement.lang=s.l;var e=a.querySelectorAll('[data-s]');for(var i=0;i<e.length;i++)e[i].style.cssText=e[i].getAttribute('data-s');if(s.d!==n.getFullYear()+'-'+('0'+(n.getMonth()+1)).slice(-2)+'-'+('0'+n.getDate()).slice(-2))a.querySelector('main').textContent='';a.onclick=function(t){var b=t.target.closest('button,input'),q=function(x){return x.getAttribute('aria-label')||x.textContent};if(!b)return;if(b.type==='checkbox')t.preventDefault();a.ilTap=[q(b),[].filter.call(a.querySelectorAll('button,input'),function(x){return q(x)===q(b)}).indexOf(b)]};performance.mark('il:snap')}catch(x){}})()";
export const SNAP_BOOT_HASH = 'sha256-g5b+IYoBNh7Aa7lL+5VPM7XLTwjHm0Yr+6GJq7ozpCw=';

export const CSP_DIRECTIVES: [directive: string, sources: string][] = [
  ['default-src', "'self'"],
  // wasm-unsafe-eval: the zxing barcode-scanner fallback (browsers without BarcodeDetector).
  // The hashes: the two boot scripts above, nothing else inline.
  ['script-src', `'self' 'wasm-unsafe-eval' '${THEME_BOOT_HASH}' '${SNAP_BOOT_HASH}'`],
  ['worker-src', "'self'"], // search worker, service worker
  // This site and Open Food Facts (lookups, uploads). Sync (WebRTC) isn't governed by CSP.
  ['connect-src', "'self' https://world.openfoodfacts.org"],
  ['img-src', "'self'"],
  // Only stylesheets from this site. Preact sets style={…} via the CSSOM (element.style), which
  // style-src doesn't restrict — never build style="…" attribute strings by hand.
  ['style-src', "'self'"],
  ['font-src', "'self'"],
  ['media-src', "'self'"], // the camera preview uses srcObject, not a URL
  ['object-src', "'none'"],
  ['base-uri', "'none'"],
  ['form-action', "'none'"],
];

export const CSP = CSP_DIRECTIVES.map(([d, s]) => `${d} ${s}`).join('; ');
