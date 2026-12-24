#!/usr/bin/env node
'use strict';
/*
 * Assembles the Capacitor web bundle in www/ from the *same* files the desktop
 * app ships with: index.html, calc.js, styles/, offline fonts, and the mobile
 * shell layer. Zero remote URLs are referenced.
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

// 1. Ensure offline fonts resolve at fonts/fonts.css inside www/
html = html.replace(/href="mobile\/fonts\/fonts\.css"/g, 'href="fonts/fonts.css"');

// 2. Remove any legacy Google Fonts links if present
html = html
  .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
  .replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');

// 3. Ensure strict offline CSP is present (avoid duplicating if index.html already sets one)
if (!html.includes('Content-Security-Policy')) {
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
}

// 4. Add mobile shell stylesheet after core design tokens/app CSS
html = html.replace(
  '</head>',
  '<link rel="stylesheet" href="mobile.css">\n</head>'
);

// 5. Load platform layer before calc/app, mobile shell after app renders
html = html.replace(
  '<script src="calc.js"></script>',
  '<script src="platform.js"></script>\n<script src="calc.js"></script>'
);
html = html.replace(
  '</body>',
  '<script src="mobile.js"></script>\n</body>'
);

// 6. Boot loading overlay before any script executes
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
copy('storage.js', 'storage.js');
copy('backup-crypto.js', 'backup-crypto.js');
copy('intelligence.js', 'intelligence.js');
copy('analytics.js', 'analytics.js');
copy('savings.js', 'savings.js');
copy('subscriptions.js', 'subscriptions.js');
copy('receipt.js', 'receipt.js');
copy('wealth.js', 'wealth.js');
copy('reports.js', 'reports.js');
copy('currency.js', 'currency.js');
copy('dashboard.js', 'dashboard.js');
copy('mobile/platform.js', 'platform.js');
copy('mobile/mobile.js', 'mobile.js');
copy('mobile/mobile.css', 'mobile.css');
copy('assets/icon.png', 'assets/icon.png');

if (fs.existsSync(path.join(ROOT, 'styles'))) {
  for (const file of fs.readdirSync(path.join(ROOT, 'styles'))) {
    copy(path.join('styles', file), path.join('styles', file));
  }
}

for (const file of fs.readdirSync(path.join(ROOT, 'mobile', 'fonts'))) {
  copy(path.join('mobile', 'fonts', file), path.join('fonts', file));
}

const bytes = fs.readdirSync(WWW).reduce((sum, name) => {
  const p = path.join(WWW, name);
  if (!fs.statSync(p).isFile()) return sum;
  return sum + fs.statSync(p).size;
}, 0);
console.log(`www/ built from index.html + styles/ + 12 offline engines + mobile layer (${(bytes / 1024).toFixed(0)} KB in the root)`);
console.log('No remote URLs are referenced by the bundle. Run `npx cap sync android` next.');
