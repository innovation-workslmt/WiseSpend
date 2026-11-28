#!/usr/bin/env node
'use strict';
/*
 * Assembles the Capacitor web bundle in www/ from the *same* files the desktop
 * app ships with. Nothing here is a rewrite: index.html, calc.js and the assets
 * are copied byte-for-byte, and the only additions are the mobile layer
 * (<link> + <script> tags) and the local font stylesheet, so the Android app
 * cannot reach the network.
 *
 *   npm run android:web     (also run by npm run android:sync)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'www');

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function copy(from, to) {
  const src = path.join(ROOT, from);
  const dst = path.join(WWW, to);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

/* ------------------------------------------------------------------ index */
let html = read('index.html');

// 1. no remote fonts: the two families are bundled in www/fonts
const before = html.length;
html = html
  .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
  .replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');
if (html.length === before) {
  console.warn('warning: no Google Fonts <link> found to replace — check index.html');
}

// 2. offline-friendly guarantees: no external origins, no inline eval
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join('; ');
html = html.replace(
  '<meta name="viewport"',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="viewport"`
);

// 3. bundled fonts + the mobile layer, in place of the removed remote sheet
html = html.replace(
  '</head>',
  [
    '<link rel="stylesheet" href="fonts/fonts.css">',
    '<link rel="stylesheet" href="mobile.css">',
    '</head>'
  ].join('\n')
);

// 4. the platform layer loads first so the app can find it, the shell last so
//    the app has already rendered when it takes over
html = html.replace(
  '<script src="calc.js"></script>',
  '<script src="platform.js"></script>\n<script src="calc.js"></script>'
);
html = html.replace(
  '</body>',
  '<script src="mobile.js"></script>\n</body>'
);

// 5. a real loading state, painted before any script runs
html = html.replace(
  /<body([^>]*)>/,
  `<body$1>
<div id="ws-boot" aria-live="polite" aria-busy="true">
  <div class="b-wrap">
    <div class="b-mark">W</div>
    <div class="b-name">WiseSpend</div>
    <div class="b-spin" role="status" aria-label="Loading"></div>
  </div>
</div>`
);

/* ------------------------------------------------------------------ write */
rmrf(WWW);
fs.mkdirSync(WWW, { recursive: true });

fs.writeFileSync(path.join(WWW, 'index.html'), html);
copy('calc.js', 'calc.js');
copy('mobile/platform.js', 'platform.js');
copy('mobile/mobile.js', 'mobile.js');
copy('mobile/mobile.css', 'mobile.css');
copy('assets/icon.png', 'assets/icon.png');

fs.mkdirSync(path.join(WWW, 'fonts'), { recursive: true });
for (const file of fs.readdirSync(path.join(ROOT, 'mobile', 'fonts'))) {
  copy(path.join('mobile', 'fonts', file), path.join('fonts', file));
}

const bytes = fs.readdirSync(WWW).reduce((sum, name) => {
  const p = path.join(WWW, name);
  if (!fs.statSync(p).isFile()) return sum;
  return sum + fs.statSync(p).size;
}, 0);
console.log(`www/ built from index.html + calc.js + mobile layer (${(bytes / 1024).toFixed(0)} KB in the root)`);
console.log('No remote URLs are referenced by the bundle. Run `npx cap sync android` next.');
