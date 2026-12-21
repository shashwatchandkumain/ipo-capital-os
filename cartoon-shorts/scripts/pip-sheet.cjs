// node scripts/pip-sheet.cjs <expressions.png> <poses.png> [characterId=pip]
// Renders a character's full expression sheet (24 busts) and a pose sheet (10 full-body poses).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '..');
const js = path.join(root, 'out', 'sheet.js');
fs.mkdirSync(path.dirname(js), { recursive: true });
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [path.join(root, 'src/characters/sheet.ts'), '--bundle', '--format=iife', '--outfile=' + js], { stdio: 'inherit' });
const id = process.argv[4] || 'pip';
const EXPR = [
  ['smile', 'Happy'], ['beaming', 'Beaming'], ['bellylaugh', 'Belly laugh'], ['smug', 'Smug'], ['proud', 'Proud'], ['wink', 'Wink'],
  ['inlove', 'In love'], ['starstruck', 'Star-struck'], ['tender', 'Tender'], ['greedy', 'Greedy'], ['devious', 'Devious'], ['brave', 'Brave'],
  ['thinking', 'Thinking'], ['confused', 'Confused'], ['suspicious', 'Suspicious'], ['worried', 'Worried'], ['gulp', 'Gulp'], ['shock', 'Shock'],
  ['alarm', 'Alarm'], ['stern', 'Scowl'], ['rage', 'Rage'], ['crying', 'Crying'], ['defeated', 'Defeated'], ['sleepy', 'Sleepy'],
];
// arm poses: elbow e / hand h from the shoulder, in head heights (x outward, y down)
const POSES = [
  ['Wave', { expr: 'beaming', wave: 0.6 }],
  ['Proud', { expr: 'proud', arms: { l: { e: [0.28, 0.32], h: [0.02, 0.62] }, r: { e: [0.28, 0.32], h: [0.02, 0.62] } } }],
  ['Cheer', { expr: 'starstruck', arms: { l: { e: [0.3, -0.3], h: [0.35, -0.72], hand: 'open' }, r: { e: [0.3, -0.3], h: [0.35, -0.72], hand: 'open' } } }],
  ['Point', { expr: 'brave', arms: { r: { e: [0.4, -0.02], h: [0.78, -0.12], hand: 'point' } } }],
  ['Thinking', { expr: 'thinking', arms: { r: { e: [0.3, 0.32], h: [-0.06, -0.3], over: true } } }],
  ['Shrug', { expr: 'confused', arms: { l: { e: [0.32, 0.3], h: [0.55, -0.02], hand: 'open' }, r: { e: [0.32, 0.3], h: [0.55, -0.02], hand: 'open' } } }],
  ['Facepalm', { expr: 'defeated', arms: { r: { e: [0.36, 0.1], h: [-0.2, -0.62], over: true, hand: 'open' } } }],
  ['Thumbs up', { expr: 'wink', arms: { r: { e: [0.3, 0.3], h: [0.32, -0.08], hand: 'thumb' } } }],
  ['Walk', { expr: 'smile', mode: 'march', phase: 0.25 }],
  ['Sit', { expr: 'tender', mode: 'sit' }],
];
const css = `body{margin:0;background:#f1e7d6;font-family:Fredoka,sans-serif;color:#241726;padding:28px 32px}
  h1{margin:0 0 6px;font-size:46px}h1 small{font-size:22px;opacity:.6;margin-left:12px}
  .g{display:grid;gap:10px 6px}.cell{text-align:center;font-size:20px;background:#f8f1e4;border-radius:18px;padding:8px 0 10px}
  canvas{display:block;margin:0 auto}`;
const page = async (b, w, h) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&display=swap" rel="stylesheet"><style>${css}</style></head><body><div id=s></div></body></html>`);
  await p.addScriptTag({ path: js });
  return p;
};
(async () => {
  const b = await chromium.launch();
  let p = await page(b, 1640, 900);
  await p.evaluate(([EXPR, id]) => {
    const c = CHARS.find(x => x.id === id);
    document.getElementById('s').innerHTML = `<h1>${c.name}<small>expression sheet</small></h1><div class=g style="grid-template-columns:repeat(6,1fr)">` +
      EXPR.map(([e, l]) => `<div class=cell><canvas width=250 height=320 data-e=${e}></canvas>${l}</div>`).join('') + '</div>';
    document.querySelectorAll('canvas').forEach(cv => drawChar(cv, id, cv.dataset.e, true));
  }, [EXPR, id]);
  await p.waitForTimeout(600);
  await p.screenshot({ path: process.argv[2], fullPage: true });
  p = await page(b, 1640, 900);
  await p.evaluate(([POSES, id]) => {
    const c = CHARS.find(x => x.id === id);
    document.getElementById('s').innerHTML = `<h1>${c.name}<small>poses</small></h1><div class=g style="grid-template-columns:repeat(5,1fr)">` +
      POSES.map(([l], i) => `<div class=cell><canvas width=290 height=483 data-i=${i}></canvas>${l}</div>`).join('') + '</div>';
    document.querySelectorAll('canvas').forEach(cv => { const o = POSES[+cv.dataset.i][1]; drawChar(cv, id, o.expr, false, o); });
  }, [POSES, id]);
  await p.waitForTimeout(600);
  await p.screenshot({ path: process.argv[3], fullPage: true });
  await b.close();
})();
