// node scripts/char-sheet.cjs <out.png>  -> one row per character: full body + 5 expressions
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '..');
const js = path.join(root, 'out', 'sheet.js');
fs.mkdirSync(path.dirname(js), { recursive: true });
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [path.join(root, 'src/characters/sheet.ts'), '--bundle', '--format=iife', '--outfile=' + js], { stdio: 'inherit' });
const EXPR = [['smile', 'Smile'], ['laugh', 'Laugh'], ['shock', 'Shock'], ['stern', 'Angry'], ['nervous', 'Nervous']];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&display=swap" rel="stylesheet"><style>
    body{margin:0;background:#f1e7d6;font-family:Fredoka,sans-serif;color:#241726;padding:24px}
    .row{display:grid;grid-template-columns:230px repeat(5,1fr);align-items:end;gap:8px;padding:14px 0;border-bottom:3px solid #e0d2ba}
    .main h2{margin:0;font-size:34px}.main p{margin:2px 0 0;font-size:16px;opacity:.75;max-width:240px}
    .cell{text-align:center;font-size:17px}.num{display:inline-block;background:#241726;color:#fff;border-radius:50%;width:38px;height:38px;line-height:38px;font-size:22px;margin-right:6px}
    canvas{display:block;margin:0 auto}</style></head><body><div id=s></div></body></html>`);
  await p.addScriptTag({ path: js });
  await p.evaluate((EXPR) => {
    const s = document.getElementById('s');
    CHARS.forEach((c, i) => {
      const row = document.createElement('div'); row.className = 'row';
      row.innerHTML = `<div class=main><canvas width=200 height=333 data-e=smile></canvas><h2><span class=num>${i + 1}</span>${c.name}</h2><p>${c.tagline}</p></div>` +
        EXPR.map(([e, l]) => `<div class=cell><canvas class=b width=240 height=307 data-e=${e}></canvas>${l}</div>`).join('');
      s.appendChild(row);
      row.querySelectorAll('canvas').forEach(cv => drawChar(cv, c.id, cv.dataset.e, cv.classList.contains('b')));
    });
  }, EXPR);
  await p.waitForTimeout(500);
  await p.screenshot({ path: process.argv[2], fullPage: true }); await b.close();
})();
