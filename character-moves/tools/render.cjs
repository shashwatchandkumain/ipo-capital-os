// Renders every Pip move to video files.
// Run from the character-moves folder:  node tools/render.cjs [MoveName ...]
// Needs Playwright (Chromium) and ffmpeg. Output goes to ./clips/
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');

const W = 720, H = 960, SCALE = 1.9, GROUND = 900, FPS = 30, MIN_SECONDS = 3;
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'clips');
fs.mkdirSync(out, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error(e); process.exit(1); });
  await page.setContent(`<canvas id=c width=${W} height=${H}></canvas>`);
  await page.addScriptTag({ path: path.join(root, 'pip.js') });
  const all = await page.evaluate(() => Pip.moves.map(m => [m, Pip.dur(m)]));
  const want = process.argv.slice(2);
  for (const [name, dur] of all.filter(([m]) => !want.length || want.includes(m))) {
    const loops = Math.max(1, Math.ceil(MIN_SECONDS / dur));
    const n = Math.round(dur * FPS);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-'));
    for (let i = 0; i < n; i++) {
      const data = await page.evaluate(([name, t, W, H, S, G]) => {
        const c = document.getElementById('c'), ctx = c.getContext('2d');
        ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate(W / 2, G); ctx.scale(S, S);
        Pip.draw(ctx, Pip.pose(name, t)); ctx.restore();
        return c.toDataURL('image/png').split(',')[1];
      }, [name, i / n, W, H, SCALE, GROUND]);
      fs.writeFileSync(path.join(tmp, `f${String(i).padStart(4, '0')}.png`), Buffer.from(data, 'base64'));
    }
    const src = ['-stream_loop', String(loops - 1), '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.png')];
    const base = path.join(out, name.toLowerCase());
    // transparent background (VP9 with alpha) for editors that support it
    ff(...src, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '32', '-row-mt', '1', base + '.webm');
    // green screen MP4 for any editor (CapCut, InShot, etc.: use chroma key)
    ff(...src, '-f', 'lavfi', '-i', `color=0x00ff00:s=${W}x${H}:r=${FPS}`, '-filter_complex', '[1][0]overlay=shortest=1,format=yuv420p',
      '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', base + '_green.mp4');
    // looping transparent GIF preview (one loop, half size)
    ff('-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.png'), '-vf',
      'fps=15,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=diff[p];[b][p]paletteuse=alpha_threshold=128',
      '-loop', '0', base + '.gif');
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(name, `${n} frames x${loops}`);
  }
  await browser.close();
})();
