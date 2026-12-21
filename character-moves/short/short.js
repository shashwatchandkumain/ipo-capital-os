// "Pip goes viral": a ~30 second 9:16 Short starring Pip.
// Needs pip.js loaded first. Set window.PIP_VO (seconds per voiceover line) before loading to fit shots to a voiceover.
// Exposes Short.draw(ctx, seconds), Short.length, Short.sfx and Short.vo (sound and voice cues), Short.lines.
(function (g) {
  const W = 1080, H = 1920, GROUND = 1580, SCALE = 2.45;
  const INK = '#1c1b29', YEL = '#ffd23f';

  // ---------- story ----------
  // Each shot: d = shortest length (s), move, vo = narrator line, cap = caption (*word* = yellow),
  // hold = stop the move at this point of its loop, x = where Pip stands, sfx = [[seconds into shot, name]].
  // When a voiceover is recorded, a shot grows to fit its line.
  const STORY = [
    { d: 2.2, move: 'Walk', x: t => -260 + 640 * Math.min(1, t / 2.1), vo: 'This is Pip.', cap: 'This is *Pip.*',
      sfx: [[.25, 'step'], [.75, 'step'], [1.25, 'step'], [1.75, 'step']] },
    { d: 1.6, move: 'Wave', vo: 'Say hi, Pip!', cap: 'Say hi, Pip!' },
    { d: 1.8, move: 'Think', vo: 'Pip has one dream.', cap: 'Pip has\none *dream.*', sfx: [[0, 'think']] },
    { d: 1.8, move: 'Point', hold: .5, phone: 'in', vo: 'To go viral.', cap: 'Go *VIRAL.*', sfx: [[0, 'whoosh'], [.15, 'pop']] },
    { d: 1.4, move: 'Hips', phone: true, vo: 'How hard can it be?', cap: 'How hard\ncan it be?' },
    { d: 2.6, move: 'Cheer', rec: 1, x: 540, vo: 'Video one. A dance!', cap: 'Video 1:\n*a dance*', sfx: [[0, 'rec']] },
    { d: 1.6, move: 'Shrug', hold: .5, phone: true, views: 3, vo: 'Three views.', cap: '*3* views.', sfx: [[.15, 'womp']] },
    { d: 2.4, move: 'Hammer', rec: 2, x: 470, vo: 'Video two. D. I. Y!', cap: 'Video 2:\n*DIY*', sfx: [[0, 'rec'], [.704, 'bang'], [2.304, 'bang']] },
    { d: 1.6, move: 'Flinch', hold: .5, phone: true, views: 7, vo: 'Seven. Views.', cap: '*7* views...', sfx: [[.15, 'womp']] },
    { d: 2.4, move: 'Sit', sad: true, x: 540, vo: 'So Pip gives up.', cap: 'Pip gives up.',
      fix: P => { P.mouth = 'frown'; P.br = -2; P.ba = -10; P.ly = .35; P.hy = 6; } },
    { d: 2.0, move: 'Talk', rec: 3, x: 540, vo: 'Then he posts one last video. Just him, being himself.', cap: 'Video 3:\n*just Pip*', sfx: [[0, 'rec']] },
    { d: 1.8, move: 'Gasp', hold: .5, phone: true, at: .7, reveal: true, vo: 'One point two MILLION views?!', cap: '*1.2M* VIEWS?!' },
    { d: 2.4, move: 'Jump', confetti: true, x: 540, vo: "Let's GO!", cap: "LET'S *GO!*",
      sfx: [[.384, 'boing'], [1.984, 'boing'], [.4, 'confetti']] },
    { d: 2.4, move: 'Tiphat', x: 540, vo: 'Turns out, you just have to be you.', cap: 'Just be\n*you.*', sfx: [[.72, 'ding2']] },
    { d: 2.0, move: 'Thumb', hold: .5, x: 540, end: true, vo: 'Follow for more Pip!', cap: 'Follow for\nmore *Pip*', sfx: [[0, 'sparkle']] }
  ];
  const VO_LEAD = .15;                       // the line starts this long after the cut
  const VOD = g.PIP_VO || [];                // recorded line lengths, set by the renderer
  let at = 0;
  const SHOTS = STORY.map((sh, i) => {
    const d = Math.max(sh.d, VOD[i] ? VOD[i] + VO_LEAD + .3 : 0);
    const o = { ...sh, s: at, e: at + d }; at += d; return o;
  });
  const LEN = at;
  const CAPS = SHOTS.map((sh, i) => [i ? sh.s : .3, sh.e, sh.cap]);
  const rev = SHOTS.find(s => s.reveal), sadShot = SHOTS.find(s => s.sad), party = SHOTS.find(s => s.confetti);
  const MK = {
    phoneIn: SHOTS.find(s => s.phone === 'in').s,
    sad: [sadShot.s, sadShot.e],
    count: rev.s + .2, reveal: rev.s + 1.1,
    party: party.s
  };
  function views(t) {
    if (t < MK.count) { let v = 0; for (const s of SHOTS) if (s.views && t >= s.s) v = s.views; return v; }
    const k = Math.min(1, (t - MK.count) / (MK.reveal - MK.count));
    return Math.round(7 + (1200000 - 7) * (k * k * k));
  }

  // sound cues for the audio track: [seconds, name]
  const SFX = [];
  SHOTS.forEach(sh => { SFX.push([sh === SHOTS[0] ? .3 : sh.s, 'pop']); (sh.sfx || []).forEach(([dt, n]) => SFX.push([sh.s + dt, n])); });
  for (let s = MK.count; s < MK.reveal; s += .06) SFX.push([s, 'tick']);
  SFX.push([MK.reveal, 'ding']);
  SFX.sort((a, b) => a[0] - b[0]);
  const VO = SHOTS.map((sh, i) => [sh.s + VO_LEAD, i, sh.vo]);

  // ---------- helpers ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const back = x => { const c = 1.9; x = clamp(x); return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shotAt = t => SHOTS.find(s => t >= s.s && t < s.e) || SHOTS[SHOTS.length - 1];
  const FONT = '"Fredoka", "Arial Rounded MT Bold", Arial, sans-serif';

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  function sky(ctx, t, sad) {
    const gr = ctx.createLinearGradient(0, 0, 0, GROUND);
    gr.addColorStop(0, sad ? '#7d8fa6' : '#6cc4ff'); gr.addColorStop(1, sad ? '#b9c3cf' : '#d4f0ff');
    ctx.fillStyle = gr; ctx.fillRect(-200, -200, W + 400, H + 400);
    // sun
    if (!sad) { ctx.fillStyle = '#fff2a8'; ctx.beginPath(); ctx.arc(880, 300, 90, 0, 7); ctx.fill(); }
    // clouds
    const r = rnd(7);
    for (let i = 0; i < 5; i++) {
      const y = 180 + r() * 900, sp = 14 + r() * 20, x = ((r() * 1400 + t * sp) % 1500) - 200;
      ctx.fillStyle = sad ? '#d5dbe3' : '#ffffff'; ctx.globalAlpha = .9;
      for (const [dx, dy, rad] of [[0, 0, 48], [50, -22, 60], [108, 0, 46]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rad, 0, 7); ctx.fill(); }
      ctx.fillRect(x, y - 10, 108, 56); ctx.globalAlpha = 1;
    }
    // hills and grass
    ctx.fillStyle = sad ? '#7a9c73' : '#9be07f';
    ctx.beginPath(); ctx.moveTo(-200, GROUND - 120); ctx.quadraticCurveTo(300, GROUND - 330, 760, GROUND - 120); ctx.quadraticCurveTo(1000, GROUND - 230, 1300, GROUND - 120); ctx.lineTo(1300, H + 200); ctx.lineTo(-200, H + 200); ctx.fill();
    ctx.fillStyle = sad ? '#5f8559' : '#6fcb57'; ctx.fillRect(-200, GROUND - 40, W + 400, H);
    ctx.fillStyle = sad ? '#557a50' : '#5db848';
    for (let x = -180; x < W + 200; x += 70) { ctx.beginPath(); ctx.ellipse(x, GROUND + 120 + (x % 140 ? 0 : 60), 26, 7, 0, 0, 7); ctx.fill(); }
  }

  function rainCloud(ctx, t, x, y) {
    ctx.fillStyle = '#6b7687';
    for (const [dx, dy, rad] of [[-70, 10, 55], [0, -20, 75], [75, 10, 55]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rad, 0, 7); ctx.fill(); }
    ctx.fillRect(x - 120, y, 240, 60);
    ctx.strokeStyle = '#8fc8ff'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const px = x - 110 + i * 27, p = (t * 1.6 + i * .37) % 1, py = y + 70 + p * 520;
      ctx.globalAlpha = 1 - p * .6; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 6, py + 30); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function phone(ctx, t, appear) {
    const k = back((t - appear) / .45); if (k <= 0) return;
    const x = 790, y = 980;
    ctx.save(); ctx.translate(x, y); ctx.rotate(.06); ctx.scale(k, k);
    rr(ctx, -175, -330, 350, 660, 52); ctx.fillStyle = INK; ctx.fill();
    rr(ctx, -152, -300, 304, 600, 34); ctx.fillStyle = '#ffffff'; ctx.fill();
    rr(ctx, -40, -318, 80, 14, 7); ctx.fillStyle = '#3a3950'; ctx.fill();
    // fake video thumbnail
    rr(ctx, -128, -270, 256, 300, 20); ctx.fillStyle = '#ffe1c7'; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(-128, -270, 256, 300, 20); ctx.clip();
    ctx.translate(0, 30); ctx.scale(.62, .62); Pip.draw(ctx, Pip.pose('Wave', (t * .6) % 1)); ctx.restore();
    // views
    const v = views(t);
    const label = v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : String(v);
    const bump = 1 + .25 * Math.max(0, 1 - Math.abs(t - MK.reveal) / .25) + (t > MK.count && t < MK.reveal ? .05 * Math.sin(t * 90) : 0);
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(0, 125); ctx.scale(bump, bump);
    ctx.font = `700 ${label.length > 4 ? 96 : 120}px ${FONT}`; ctx.fillStyle = v >= 1e6 ? '#ff3355' : INK; ctx.fillText(label, 0, 0); ctx.restore();
    ctx.font = `600 40px ${FONT}`; ctx.fillStyle = '#6b6f80'; ctx.fillText('views', 0, 210);
    // eye icon
    ctx.strokeStyle = '#6b6f80'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(-82, 210, 24, 14, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#6b6f80'; ctx.beginPath(); ctx.arc(-82, 210, 7, 0, 7); ctx.fill();
    ctx.restore();
  }

  function recFrame(ctx, t, s) {
    ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    const m = 70, L = 120;
    for (const [x, y, dx, dy] of [[m, 300, 1, 1], [W - m, 300, -1, 1], [m, H - 240, 1, -1], [W - m, H - 240, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x, y + dy * L); ctx.lineTo(x, y); ctx.lineTo(x + dx * L, y); ctx.stroke();
    }
    if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#ff2d4b'; ctx.beginPath(); ctx.arc(m + 60, 380, 20, 0, 7); ctx.fill(); }
    ctx.font = `700 46px ${FONT}`; ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText('REC', m + 96, 382);
    const sec = Math.floor(t - s); ctx.textAlign = 'right'; ctx.fillText(`00:0${sec}`, W - m - 30, 382);
    ctx.restore();
  }

  function confetti(ctx, t, s) {
    const r = rnd(42), cols = ['#ff7a1a', '#18b2a4', YEL, '#ff3355', '#6c5cff', '#ffffff'];
    for (let i = 0; i < 140; i++) {
      const delay = r() * .5, u = t - s - delay; const x0 = r() * W, vx = (r() - .5) * 300, sp = 500 + r() * 500, rot = r() * 6, c = cols[i % cols.length], w = 16 + r() * 14;
      if (u < 0) continue;
      const x = x0 + vx * u + Math.sin(u * 4 + i) * 40, y = -60 + sp * u;
      if (y > H + 50) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot + u * 6); ctx.scale(1, Math.cos(u * 8 + i)); ctx.fillStyle = c; ctx.fillRect(-w / 2, -w / 4, w, w / 2); ctx.restore();
    }
  }

  function caption(ctx, t) {
    const c = CAPS.find(([s, e]) => t >= s && t < e); if (!c) return;
    const [s, , text] = c;
    const k = back((t - s) / .22);
    const lines = text.split('\n');
    const size = lines.some(l => l.replace(/\*/g, '').length > 11) ? 104 : 124;
    ctx.save(); ctx.translate(W / 2, 470 - (lines.length - 1) * size * .5); ctx.scale(k, k); ctx.rotate(-.02);
    ctx.font = `700 ${size}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    lines.forEach((line, li) => {
      // split into plain and *highlighted* pieces
      const parts = line.split('*').map((p, i) => [p, i % 2 === 1]);
      const total = parts.reduce((a, [p]) => a + ctx.measureText(p).width, 0);
      let x = -total / 2; const y = li * size * 1.02;
      for (const [p, hi] of parts) {
        if (!p) continue;
        ctx.textAlign = 'left';
        ctx.lineWidth = 22; ctx.strokeStyle = INK; ctx.strokeText(p, x, y);
        ctx.fillStyle = hi ? YEL : '#ffffff'; ctx.fillText(p, x, y);
        x += ctx.measureText(p).width;
      }
    });
    ctx.restore();
  }

  function draw(ctx, t) {
    const sh = shotAt(t), u = t - sh.s;
    ctx.save();
    // camera: punch-in at every cut, slow push, shake on bangs
    const punch = 1 + .07 * Math.exp(-u * 7) + .03 * u / (sh.e - sh.s);
    let shake = 0;
    for (const [s, n] of SFX) if (n === 'bang' && t > s && t < s + .25) shake = 14 * (1 - (t - s) / .25);
    ctx.translate(W / 2 + Math.sin(t * 90) * shake, H * .62 + Math.cos(t * 77) * shake);
    ctx.scale(punch, punch); ctx.translate(-W / 2, -H * .62);

    sky(ctx, t, !!sh.sad);
    if (sh.phone) phone(ctx, t, sh.phone === 'in' ? sh.s : sh.s - .45);

    // Pip
    const dur = Pip.dur(sh.move);
    let mt = u / dur;
    if (sh.hold !== undefined) mt = Math.min(mt * (sh.at ? 1 / sh.at : 1), sh.hold); else mt %= 1;
    const P = Pip.pose(sh.move, mt);
    if (sh.fix) sh.fix(P);
    if (sh.phone && sh.move === 'Point') P.lx = .9;
    if (sh.phone && sh.move !== 'Point') P.lx = Math.max(P.lx, .5);
    const x = typeof sh.x === 'function' ? sh.x(u) : sh.x ?? 330;
    ctx.save(); ctx.translate(x, GROUND); ctx.scale(SCALE, SCALE); Pip.draw(ctx, P); ctx.restore();

    if (sh.sad) rainCloud(ctx, t, x, GROUND - 840);
    ctx.restore();

    if (sh.rec) recFrame(ctx, t, sh.s);
    if (t > MK.party && t < MK.party + 3.3) confetti(ctx, t, MK.party);
    caption(ctx, t);
    // flash on the big reveal
    const fl = Math.max(0, 1 - Math.abs(t - MK.reveal) / .12);
    if (fl) { ctx.fillStyle = `rgba(255,255,255,${fl * .8})`; ctx.fillRect(0, 0, W, H); }
    // quick fade from white at the very start, to black at the end
    if (t > LEN - .35) { ctx.fillStyle = `rgba(0,0,0,${(t - (LEN - .35)) / .35})`; ctx.fillRect(0, 0, W, H); }
  }

  g.Short = { W, H, length: LEN, draw, sfx: SFX, vo: VO, lines: STORY.map(s => s.vo), markers: MK };
})(typeof window !== 'undefined' ? window : globalThis);
