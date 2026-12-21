// Renders short/ to an MP4 with voiceover, music and sound effects.
// Run from character-moves:  node tools/render-short.cjs
// Needs Playwright (Chromium), ffmpeg, and Python 3 with numpy.
// The voiceover is recorded into short/voice/ the first time (or when a line changes), with Kokoro TTS:
// set PIP_TTS_PYTHON to a Python that has kokoro-onnx installed and KOKORO_MODELS to the model folder.
// PIP_NO_VOICE=1 renders without a voiceover.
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
  const url = 'file://' + path.join(root, 'short', 'index.html') + '?render';
  await page.goto(url);

  // voiceover: reuse the recorded lines if the script hasn't changed, otherwise record them
  let vo = null;
  if (!process.env.PIP_NO_VOICE) {
    const lines = await page.evaluate(() => Short.lines);
    const vdir = path.join(root, 'short', 'voice'), vjson = path.join(vdir, 'voice.json');
    const same = () => fs.existsSync(vjson) && JSON.stringify(JSON.parse(fs.readFileSync(vjson)).lines.map(l => l.text)) === JSON.stringify(lines);
    if (!same()) {
      fs.writeFileSync(path.join(tmp, 'lines.json'), JSON.stringify(lines));
      execFileSync(process.env.PIP_TTS_PYTHON || 'python3', [path.join(__dirname, 'short-voice.py'), path.join(tmp, 'lines.json'), vdir], { stdio: 'inherit' });
    }
    vo = JSON.parse(fs.readFileSync(vjson)).lines.map((l, i) => ({ seconds: l.seconds, file: path.join(vdir, `line-${String(i).padStart(2, '0')}.wav`) }));
    await page.addInitScript(d => { window.PIP_VO = d; }, vo.map(v => v.seconds));
    await page.goto(url);
  }
  await page.evaluate(() => document.fonts.load('700 40px Fredoka'));
  const { length, sfx, cuesVO, markers } = await page.evaluate(() => ({ length: Short.length, sfx: Short.sfx, cuesVO: Short.vo, markers: Short.markers }));
  const secs = only || length;
  const voice = vo ? cuesVO.map(([at, i]) => [at, vo[i].file]) : [];
  fs.writeFileSync(path.join(tmp, 'cues.json'), JSON.stringify({ length: secs, sfx, markers, voice }));
  console.log(`length ${length.toFixed(1)} s`);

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
