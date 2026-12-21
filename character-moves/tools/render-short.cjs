// Renders short/ to an MP4 with sound.  Run from character-moves:  node tools/render-short.cjs
// Needs Playwright (Chromium), ffmpeg, and Python 3 with numpy.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.resolve(__dirname, '..');
const FPS = 30;
const outDir = path.join(root, 'shorts'); fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pipshort-'));
const only = process.argv[2] ? Number(process.argv[2]) : null;  // optional: render up to N seconds for a test

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', e => { console.error(e); process.exit(1); });
  await page.goto('file://' + path.join(root, 'short', 'index.html') + '?render');
  await page.evaluate(() => document.fonts.load('700 40px Fredoka'));
  const { length, sfx } = await page.evaluate(() => ({ length: Short.length, sfx: Short.sfx }));
  const secs = only || length;
  fs.writeFileSync(path.join(tmp, 'cues.json'), JSON.stringify({ length: secs, sfx }));

  const video = path.join(tmp, 'video.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', video], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(secs * FPS);
  for (let i = 0; i < n; i++) {
    const b64 = await page.evaluate(t => { renderAt(t); return document.getElementById('c').toDataURL('image/jpeg', .93).split(',')[1]; }, i / FPS);
    if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`frame ${i}/${n}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await browser.close();

  const audio = path.join(tmp, 'audio.wav');
  execFileSync('python3', [path.join(__dirname, 'short-audio.py'), path.join(tmp, 'cues.json'), audio], { stdio: 'inherit' });
  const out = path.join(outDir, only ? 'test.mp4' : 'pip-goes-viral.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-i', audio, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('wrote', out);
})();
