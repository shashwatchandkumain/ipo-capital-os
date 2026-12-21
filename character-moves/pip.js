// Pip: an original cartoon character, drawn and animated entirely in code.
// Usage: Pip.draw(ctx, Pip.pose('Wave', t))  where t runs 0..1 over one loop.
// The character's origin is the ground point between its feet; up is negative y.
(function (g) {
  const C = {
    ink: '#1c1b29', skin: '#ffe6cc', cheek: '#ff9f8c',
    hood: '#ff7a1a', hoodD: '#d95f0b', hat: '#18b2a4', hatD: '#0e8a7f',
    pants: '#34384d', shoe: '#ffffff', sole: '#e8414b', white: '#ffffff'
  };
  const UP = 46, FO = 42, TH = 56, SH = 54;           // limb lengths
  const HIP = -110, SH_X = 34, SH_Y = -194, HEAD = -258, HR = 54;
  const R = Math.PI / 180, TAU = Math.PI * 2;

  // ---------- helpers ----------
  const S = (t, n = 1) => Math.sin(TAU * t * n);
  const ease = x => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  // keyframes [[t,v],...] that loop back to the first value at t=1; v may be a number or array
  function kf(t, pts) {
    for (let i = 0; i < pts.length; i++) {
      const [t0, v0] = pts[i];
      const [t1, v1] = i + 1 < pts.length ? pts[i + 1] : [1, pts[0][1]];
      if (t >= t0 && t < t1) {
        const k = ease((t - t0) / (t1 - t0));
        return Array.isArray(v0) ? v0.map((x, j) => x + (v1[j] - x) * k) : v0 + (v1 - v0) * k;
      }
    }
    return pts[0][1];
  }
  const at = (t, list) => { let r = list[0][1]; for (const [a, v] of list) if (t >= a) r = v; return r; };
  const blink = (t, when = .82) => Math.max(0, 1 - Math.abs(t - when) / .03);

  // two-bone IK: angles (deg) measured from straight down, positive = outward for that side
  // bend: 1 / -1 picks the elbow side; left out, the elbow goes outward (away from the body)
  function ik(side, ox, oy, tx, ty, l1, l2, bend) {
    const u = (tx - ox) * side, v = ty - oy;
    const d = Math.max(Math.abs(l1 - l2) + .5, Math.min(l1 + l2 - .5, Math.hypot(u, v)));
    const b = Math.atan2(u, v);
    const al = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
    const be = Math.acos((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2));
    if (bend === undefined) bend = Math.sin(b + al) >= Math.sin(b - al) ? 1 : -1;
    return [(b + bend * al) / R, -bend * (Math.PI - be) / R];
  }
  // hand target in body frame
  const arm = (P, side, x, y, bend) => ik(side, side * SH_X, SH_Y + P.sh, x, y, UP, FO, bend);
  // foot target in world (ground = 0)
  const leg = (P, side, x, y = 0, bend) => ik(side, side * 16, HIP, x - P.x, y - P.y, TH, SH, bend);
  const restHand = side => [side * 44, -112];

  function base() {
    return {
      x: 0, y: 0, rot: 0, sx: 1, sy: 1, back: false,
      head: 0, hy: 0, lx: 0, ly: 0, sh: 0,
      lA: [12, -8], rA: [12, -8], lL: [5, 0], rL: [5, 0], lLs: [1, 1], rLs: [1, 1],
      hl: 'open', hr: 'open', eyes: 'open', blink: 0, eyesR: null,
      mouth: 'smile', mo: 0, br: 0, ba: 0,
      hat: 0, hatR: 0, hatX: 0, prop: null, fx: null, t: 0
    };
  }

  // world-direction swing: positive = toward screen right, for either side
  const sw = (side, deg) => side * deg;

  // ---------- moves ----------
  const M = {
    Armsup: [2.2, (t, P) => {
      const up = kf(t, [[0, 0], [.18, 1], [.78, 1]]);
      P.lA = P.rA = [12 + 153 * up, -8 + 18 * up];
      P.y = -6 * up * Math.abs(S(t, 3)) * (up > .95);
      P.sh = -8 * up; P.eyes = up > .5 ? 'happy' : 'open'; P.mouth = up > .5 ? 'grin' : 'smile';
      P.blink = blink(t, .1);
    }],
    Belly: [2, (t, P) => {
      const c = Math.cos(TAU * t * 2) * 7, s = S(t, 2) * 5;
      P.lA = arm(P, -1, -14 + c, -146 + s); P.rA = arm(P, 1, 18 + c, -150 + s);
      P.rot = S(t) * 2; P.head = S(t) * 5; P.eyes = 'closed'; P.mouth = 'grin'; P.mo = .3; P.fx = 'hearts';
    }],
    Cheer: [1.2, (t, P) => {
      const b = Math.abs(S(t, 2));
      P.y = -b * 34; P.sy = 1 + .04 * S(t, 2);
      P.rA = kf(t, [[0, [150, 25]], [.5, [105, 60]]]);
      P.lA = kf(t, [[0, [105, 60]], [.5, [150, 25]]]);
      P.hl = P.hr = 'fist'; P.eyes = 'happy'; P.mouth = 'grin'; P.mo = .6;
      P.lL = P.rL = [8 + 10 * b, -20 * b]; P.fx = 'sparkle';
    }],
    Duck: [2.4, (t, P) => {
      const d = kf(t, [[0, 0], [.14, 1], [.72, 1]]);
      P.y = 46 * d + Math.sin(t * 90) * 1.5 * d;
      P.lL = leg(P, -1, -28, 0); P.rL = leg(P, 1, 28, 0);
      P.hy = 10 * d; P.rot = 0;
      const hx = 22, hy = HEAD - 30 + 10 * d;
      P.lA = arm(P, -1, ...[0, 1].map(i => restHand(-1)[i] + ([-hx, hy][i] - restHand(-1)[i]) * d));
      P.rA = arm(P, 1, ...[0, 1].map(i => restHand(1)[i] + ([hx, hy][i] - restHand(1)[i]) * d));
      P.eyes = d > .3 ? 'squint' : 'wide'; P.mouth = d > .3 ? 'teeth' : 'o'; P.hat = -4 * d; P.hatR = -8 * d;
      P.fx = d > .5 ? 'sweat' : null;
    }],
    Feel: [3, (t, P) => {
      P.rA = arm(P, 1, 14, -166); P.lA = [kf(t, [[0, 30], [.5, 45]]), 25];
      P.head = S(t) * 9; P.rot = S(t) * 3; P.eyes = 'closed'; P.mouth = 'smile'; P.br = 4; P.fx = 'hearts';
    }],
    Fist: [1.4, (t, P) => {
      P.rA = [128 + 9 * S(t, 4), 38 + 10 * S(t, 4)]; P.hr = 'fist';
      P.lA = [18, -30]; P.hl = 'fist';
      P.rot = 4 + 1.5 * S(t, 4); P.x = 2 * S(t, 4); P.ba = 22; P.mouth = 'teeth'; P.eyes = 'open';
      P.fx = 'steam';
    }],
    Flinch: [1.8, (t, P) => {
      const f = kf(t, [[0, 0], [.08, 1], [.55, 1], [.75, 0]]);
      const j = f > .5 ? Math.sin(t * 160) * 2.5 : 0;
      P.rot = -11 * f; P.x = -14 * f + j; P.sh = -8 * f;
      const L = restHand(-1), Rh = restHand(1);
      P.lA = arm(P, -1, L[0] + (-26 - L[0]) * f, L[1] + (-238 - L[1]) * f);
      P.rA = arm(P, 1, Rh[0] + (30 - Rh[0]) * f, Rh[1] + (-226 - Rh[1]) * f);
      P.hl = P.hr = 'open'; P.lL = [5 + 4 * f, -6 * f]; P.rL = [5 + 10 * f, 0];
      P.eyes = f > .3 ? 'squint' : 'open'; P.mouth = f > .3 ? 'teeth' : 'smile'; P.lx = -.4 * f;
      P.fx = f > .5 ? 'shock' : null;
    }],
    Gasp: [2, (t, P) => {
      const g = kf(t, [[0, 0], [.1, 1], [.75, 1]]);
      P.y = -14 * Math.max(0, 1 - Math.abs(t - .1) / .08);
      const L = restHand(-1), Rh = restHand(1);
      P.lA = arm(P, -1, L[0] + (-46 - L[0]) * g, L[1] + (-232 - L[1]) * g);
      P.rA = arm(P, 1, Rh[0] + (46 - Rh[0]) * g, Rh[1] + (-232 - Rh[1]) * g);
      P.eyes = g > .3 ? 'wide' : 'open'; P.mouth = g > .3 ? 'o' : 'smile'; P.mo = .7 * g; P.br = 8 * g;
      P.rot = -4 * g; P.fx = g > .5 ? 'shock' : null;
    }],
    Hammer: [1.6, (t, P) => {
      P.rA = kf(t, [[0, [100, 30]], [.32, [168, 40]], [.44, [62, 8]], [.7, [62, 8]]]);
      P.prop = 'hammer'; P.hr = 'fist';
      const hit = t > .44 && t < .62;
      P.rot = kf(t, [[0, 0], [.32, -6], [.44, 10], [.7, 10]]);
      P.y = hit ? Math.sin((t - .44) * 120) * 2 : 0;
      P.lA = [30, -40]; P.hl = 'fist'; P.ba = 18; P.mouth = hit ? 'teeth' : 'flat';
      P.lL = [10, 0]; P.rL = [12, 0]; P.fx = hit ? 'bang' : null;
    }],
    Hips: [3, (t, P) => {
      P.lA = arm(P, -1, -40, -124); P.rA = arm(P, 1, 40, -124); P.hl = P.hr = 'hidden';
      P.x = 5 * S(t); P.rot = -2 * S(t); P.head = 6 + 3 * S(t, 2); P.lL = [7, 0]; P.rL = [9, 0];
      P.mouth = 'smirk'; P.blink = blink(t, .6); P.ba = -6;
    }],
    Jump: [1.6, (t, P) => {
      P.y = kf(t, [[0, 0], [.14, 22], [.24, -90], [.42, -135], [.6, -20], [.66, 24], [.8, 0]]);
      P.sy = t > .6 && t < .74 ? .93 : t > .2 && t < .3 ? 1.06 : 1;
      if (P.y > 0) { P.lL = leg(P, -1, -20); P.rL = leg(P, 1, 20); }
      else { const k = Math.min(1, -P.y / 100); P.lL = P.rL = [10 + 20 * k, -50 * k]; }
      const up = Math.min(1, Math.max(0, -P.y / 60));
      P.lA = P.rA = [20 + 130 * up, 10 + 20 * up]; P.hl = P.hr = up > .5 ? 'fist' : 'open';
      P.eyes = up > .4 ? 'happy' : 'open'; P.mouth = up > .4 ? 'grin' : 'smile'; P.mo = .5;
    }],
    Kneel: [3, (t, P) => {
      const k = kf(t, [[0, 0], [.2, 1], [.8, 1]]);
      P.y = 56 * k;
      // one knee up (foot planted ahead), the other knee on the ground with the shin behind
      P.lL = [5 - 85 * k, 80 * k];
      P.rL = [5 - 15 * k, -80 * k];
      P.rA = arm(P, 1, 10 + 34 * (1 - k), -162 + 50 * (1 - k)); P.hr = k > .5 ? 'fist' : 'open';
      P.lA = arm(P, -1, -44 - 6 * k, -112 + 24 * k);
      P.hy = 6 * k; P.ly = .4 * k; P.eyes = k > .6 ? 'closed' : 'open'; P.mouth = 'smile';
    }],
    Laugh: [1.4, (t, P) => {
      const b = Math.abs(S(t, 3));
      P.y = -b * 8; P.hy = -3; P.ly = -.35; P.rot = S(t, 3) * 2;
      P.rA = arm(P, 1, 16, -150 + 4 * S(t, 3)); P.lA = [62 + 18 * S(t, 3), 60];
      P.eyes = 'happy'; P.mouth = 'grin'; P.mo = .5 + .4 * b; P.fx = 'ha';
    }],
    Lean: [3.2, (t, P) => {
      P.rot = -10 + S(t) * 1; P.x = 6;
      P.lA = arm(P, -1, -74, -206); P.rA = arm(P, 1, 30, -112); P.hr = 'hidden';
      P.lL = leg(P, -1, -6); P.rL = leg(P, 1, -30, -2, -1);
      P.ly = -.2; P.lx = .3 * S(t); P.mouth = 'smirk'; P.blink = blink(t, .5); P.sh = S(t, 2) * 1.5;
    }],
    No: [1.6, (t, P) => {
      P.lx = -.85 * S(t, 2); P.head = 4 * S(t, 2);
      P.rA = [118, 48 + 22 * S(t, 2)]; P.hr = 'point';
      P.mouth = 'frown'; P.ba = 10; P.blink = blink(t, .5);
    }],
    Nod: [1.4, (t, P) => {
      const n = S(t, 2);
      P.ly = .55 * n; P.hy = 5 * n; P.eyes = n > .6 ? 'closed' : 'open'; P.mouth = 'smile'; P.br = 2;
      P.rot = 1.5 * n;
    }],
    Pocket: [3, (t, P) => {
      P.lA = arm(P, -1, -30, -108); P.rA = arm(P, 1, 30, -108); P.hl = P.hr = 'hidden';
      P.y = -3 * Math.max(0, S(t, 2)); P.rot = 2 * S(t);
      P.lx = .7 * S(t); P.mouth = 'o'; P.mo = -.4; P.fx = 'notes'; P.blink = blink(t, .3);
    }],
    Point: [2, (t, P) => {
      const j = kf(t, [[0, 0], [.15, 1], [.25, .7], [.35, 1], [.85, 1]]);
      P.rA = [12 + 88 * j, -8 + 6 * j]; P.hr = j > .5 ? 'point' : 'open';
      P.lA = arm(P, -1, -40, -124); P.hl = 'hidden';
      P.lx = .8 * j; P.rot = 4 * j; P.mouth = j > .5 ? 'o' : 'smile'; P.mo = .2; P.br = 5 * j;
    }],
    Run: [.6, (t, P) => {
      const w = S(t), w2 = Math.cos(TAU * t);
      P.rot = 10; P.y = -Math.abs(S(t)) * 14;
      for (const [side, ph] of [[-1, 1], [1, -1]]) {
        const sw1 = 44 * w * ph, bend = 40 + 60 * Math.max(0, -w2 * ph);
        P[side < 0 ? 'lL' : 'rL'] = [sw(side, sw1), sw(side, -bend)];
        P[side < 0 ? 'lA' : 'rA'] = [sw(side, -48 * w * ph), sw(side, 85)];
      }
      P.hl = P.hr = 'fist'; P.lx = .8; P.eyes = 'open'; P.mouth = 'grin'; P.mo = .3; P.fx = 'speed';
    }],
    Salute: [2.4, (t, P) => {
      const s = kf(t, [[0, 0], [.18, 1], [.8, 1]]);
      const Rh = restHand(1);
      P.rA = arm(P, 1, Rh[0] + (50 - Rh[0]) * s, Rh[1] + (-272 - Rh[1]) * s); P.hr = 'flat';
      P.sh = -4 * s; P.ly = -.1 * s; P.mouth = s > .5 ? 'flat' : 'smile'; P.ba = 8 * s;
      P.lL = P.rL = [5 - 3 * s, 0];
    }],
    Shrug: [1.8, (t, P) => {
      const s = kf(t, [[0, 0], [.2, 1], [.65, 1]]);
      P.sh = -14 * s; P.lA = P.rA = [12 + 24 * s, -8 + 88 * s];
      P.head = 10 * s; P.br = 7 * s; P.mouth = s > .5 ? 'wavy' : 'smile'; P.lx = -.4 * s; P.ly = -.2 * s;
    }],
    Sit: [3, (t, P) => {
      P.y = 72; P.lL = P.rL = [72, -142];
      P.lA = arm(P, -1, -54, -100); P.rA = arm(P, 1, 54, -100);
      P.rot = S(t) * 1.5; P.head = S(t) * 4; P.blink = blink(t, .4); P.mouth = 'smile';
    }],
    Talk: [2.4, (t, P) => {
      P.mouth = 'talk'; P.mo = Math.abs(S(t, 5)) * (.5 + .5 * Math.abs(S(t, 1.5)));
      P.rA = kf(t, [[0, [30, 60]], [.25, [55, 90]], [.5, [35, 70]], [.75, [60, 100]]]);
      P.lA = kf(t, [[0, [22, 20]], [.4, [40, 70]], [.7, [26, 30]]]);
      P.br = 4 * Math.abs(S(t, 2)); P.head = 4 * S(t); P.hy = Math.abs(S(t, 5)) * -2; P.blink = blink(t, .66);
    }],
    Thumb: [2, (t, P) => {
      const s = kf(t, [[0, 0], [.18, 1], [.82, 1]]);
      const Rh = restHand(1);
      P.rA = arm(P, 1, Rh[0] + (70 - Rh[0]) * s, Rh[1] + (-176 - Rh[1]) * s); P.hr = s > .5 ? 'thumb' : 'open';
      P.eyesR = s > .5 ? 'closed' : null; P.mouth = s > .5 ? 'grin' : 'smile'; P.mo = .2;
      P.head = 6 * s; P.fx = s > .7 ? 'sparkle' : null;
    }],
    Tiphat: [2.4, (t, P) => {
      const r = kf(t, [[0, 0], [.18, 1], [.78, 1]]);
      const lift = kf(t, [[0, 0], [.2, 0], [.36, 1], [.6, 1], [.72, 0]]);
      P.hat = 34 * lift; P.hatR = 16 * lift; P.hatX = 10 * lift;
      const Rh = restHand(1), tx = 66 + 10 * lift, ty = HEAD - 40 - 34 * lift;
      P.rA = arm(P, 1, Rh[0] + (tx - Rh[0]) * r, Rh[1] + (ty - Rh[1]) * r);
      P.rot = 6 * lift; P.ly = .3 * lift; P.eyes = lift > .5 ? 'closed' : 'open'; P.mouth = 'smile';
    }],
    Turn: [2, (t, P) => {
      const c = Math.cos(TAU * t);
      P.sx = Math.abs(c) < .08 ? .08 * Math.sign(c || 1) : c; P.back = c < 0; P.lx = S(t) * .9;
      P.y = -4 * Math.abs(S(t, 2)); P.lA = P.rA = [14, -10];
    }],
    Walk: [1, (t, P) => {
      const w = S(t), w2 = Math.cos(TAU * t);
      P.y = -Math.abs(S(t)) * 6 + 3; P.rot = 3;
      for (const [side, ph] of [[-1, 1], [1, -1]]) {
        const bend = 10 + 32 * Math.max(0, -w2 * ph);
        P[side < 0 ? 'lL' : 'rL'] = [sw(side, 24 * w * ph), sw(side, -bend)];
        P[side < 0 ? 'lA' : 'rA'] = [sw(side, -24 * w * ph) + 6, sw(side, 18)];
      }
      P.lx = .7; P.mouth = 'smile'; P.blink = blink(t, .7);
    }],
    Wave: [1.6, (t, P) => {
      const s = kf(t, [[0, 0], [.12, 1], [.88, 1]]);
      P.rA = [12 + 140 * s, -8 + (30 + 28 * S(t, 3)) * s];
      P.head = 7 * s; P.eyes = 'happy'; P.mouth = 'grin'; P.mo = .3; P.rot = -2 * s;
    }],
    Think: [3, (t, P) => {
      P.rA = arm(P, 1, 22, -206); P.hr = 'fist';
      P.lA = arm(P, -1, 30, -150);
      P.lx = .45 + .1 * S(t); P.ly = -.6; P.head = -7 + 2 * S(t); P.mouth = 'flat'; P.br = 5; P.ba = -8;
      P.fx = 'q'; P.blink = blink(t, .5);
    }]
  };

  function pose(name, t) {
    const P = base(); P.t = t;
    const m = M[name]; if (m) m[1](t % 1, P);
    return P;
  }

  // ---------- drawing ----------
  function limb(ctx, sx, sy, a1, a2, l1, l2, side, w, col, s1 = 1, s2 = 1) {
    const d1 = a1 * R, d2 = (a1 + a2) * R;
    const ex = sx + side * Math.sin(d1) * l1 * s1, ey = sy + Math.cos(d1) * l1 * s1;
    const hx = ex + side * Math.sin(d2) * l2 * s2, hy = ey + Math.cos(d2) * l2 * s2;
    for (const [lw, c] of [[w + 7, C.ink], [w, col]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    }
    return { ex, ey, hx, hy, ang: Math.atan2(side * Math.sin(d2), Math.cos(d2)), side };
  }
  function blob(ctx, fill, lw = 4.5) { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.stroke(); }

  function hand(ctx, h, type, sleeve) {
    if (type === 'hidden') return;
    const dx = Math.sin(h.ang), dy = Math.cos(h.ang);
    // cuff
    ctx.beginPath(); ctx.arc(h.hx - dx * 2, h.hy - dy * 2, 10, 0, TAU); blob(ctx, sleeve, 4);
    const r = type === 'fist' || type === 'thumb' || type === 'point' ? 13 : 12.5;
    const cx = h.hx + dx * 9, cy = h.hy + dy * 9;
    if (type === 'point') {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dx * 20, cy + dy * 20); ctx.stroke();
      ctx.strokeStyle = C.skin; ctx.lineWidth = 5; ctx.stroke();
    }
    if (type === 'thumb') {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 20); ctx.stroke();
      ctx.strokeStyle = C.skin; ctx.lineWidth = 5; ctx.stroke();
    }
    if (type === 'flat') {
      ctx.beginPath(); ctx.ellipse(cx, cy, 8, 13, -h.ang, 0, TAU); blob(ctx, C.skin);
      return;
    }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); blob(ctx, C.skin);
    if (type === 'fist') {
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, 5, -.4 + h.ang, 1.6 + h.ang); ctx.stroke();
    }
  }

  function hammer(ctx, h) {
    const dx = Math.sin(h.ang), dy = Math.cos(h.ang);
    const cx = h.hx + dx * 7, cy = h.hy + dy * 7;
    const ex = cx + dx * 58, ey = cy + dy * 58;
    for (const [lw, c] of [[13, C.ink], [7, '#c98a4b']]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(cx - dx * 14, cy - dy * 14); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(-h.ang);
    ctx.beginPath(); ctx.roundRect(-22, -6, 44, 24, 5); blob(ctx, '#9aa3b5');
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(-17, -1, 34, 4);
    ctx.restore();
  }

  function shoe(ctx, x, y, side) {
    ctx.beginPath(); ctx.ellipse(x + side * 6, y + 2, 17, 10, 0, 0, TAU); blob(ctx, C.shoe);
    ctx.fillStyle = C.sole; ctx.fillRect(x + side * 6 - 15, y + 7, 30, 3);
  }

  function eye(ctx, x, y, type, P) {
    ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink; ctx.lineWidth = 4.5;
    if (type === 'open') {
      const ry = 10 * (1 - P.blink * .9);
      ctx.beginPath(); ctx.ellipse(x, y, 7, Math.max(1.2, ry), 0, 0, TAU); ctx.fill();
      if (ry > 4) { ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(x + 2.5, y - 3.5, 2.4, 0, TAU); ctx.fill(); }
    } else if (type === 'closed') {
      ctx.beginPath(); ctx.arc(x, y - 3, 8, .2 * Math.PI, .8 * Math.PI); ctx.stroke();
    } else if (type === 'happy') {
      ctx.beginPath(); ctx.arc(x, y + 4, 8, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
    } else if (type === 'wide') {
      ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fillStyle = C.white; ctx.fill(); ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
    } else if (type === 'squint') {
      const s = Math.sign(x) || 1;
      ctx.beginPath(); ctx.moveTo(x - 7 * s, y - 7); ctx.lineTo(x + 6 * s, y); ctx.lineTo(x - 7 * s, y + 7); ctx.stroke();
    }
  }

  function mouth(ctx, x, y, P) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5; ctx.fillStyle = C.ink;
    const m = P.mouth, o = P.mo;
    ctx.beginPath();
    if (m === 'smile') { ctx.arc(x, y - 6, 12, .2 * Math.PI, .8 * Math.PI); ctx.stroke(); }
    else if (m === 'smirk') { ctx.moveTo(x - 10, y + 2); ctx.quadraticCurveTo(x + 4, y + 6, x + 12, y - 4); ctx.stroke(); }
    else if (m === 'flat') { ctx.moveTo(x - 9, y + 2); ctx.lineTo(x + 9, y + 2); ctx.stroke(); }
    else if (m === 'frown') { ctx.arc(x, y + 12, 11, 1.25 * Math.PI, 1.75 * Math.PI); ctx.stroke(); }
    else if (m === 'wavy') { ctx.moveTo(x - 12, y + 2); ctx.bezierCurveTo(x - 6, y - 5, x, y + 8, x + 6, y); ctx.lineTo(x + 12, y - 2); ctx.stroke(); }
    else if (m === 'grin') {
      const h = 10 + 10 * o;
      ctx.moveTo(x - 16, y - 3); ctx.lineTo(x + 16, y - 3); ctx.quadraticCurveTo(x + 15, y + h, x, y + h); ctx.quadraticCurveTo(x - 15, y + h, x - 16, y - 3);
      ctx.closePath(); ctx.fillStyle = '#7a1f2b'; ctx.fill(); ctx.stroke();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#ff6f7d'; ctx.beginPath(); ctx.ellipse(x, y + h, 9, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = C.white; ctx.fillRect(x - 14, y - 3, 28, 5); ctx.restore();
    }
    else if (m === 'o' || m === 'talk') {
      const ry = m === 'talk' ? 2 + 11 * o : 8 + 6 * o, rx = m === 'talk' ? 9 + 2 * o : 7 + 3 * o;
      ctx.ellipse(x, y + 2, rx, Math.max(2, ry), 0, 0, TAU); ctx.fillStyle = '#7a1f2b'; ctx.fill(); ctx.stroke();
    }
    else if (m === 'teeth') {
      ctx.roundRect(x - 14, y - 5, 28, 14, 5); ctx.fillStyle = C.white; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 13, y + 2); ctx.lineTo(x + 13, y + 2);
      for (const k of [-6, 0, 6]) { ctx.moveTo(x + k, y - 5); ctx.lineTo(x + k, y + 9); } ctx.stroke();
    }
  }

  function headDraw(ctx, P) {
    const fx = P.lx * 12, fy = P.ly * 10;
    // head
    ctx.beginPath(); ctx.arc(0, 0, HR, 0, TAU); blob(ctx, C.skin, 5);
    if (P.back) {
      // back of head: hair patch and hood
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, HR - 2.5, 0, TAU); ctx.clip();
      ctx.fillStyle = '#4a3226'; ctx.beginPath(); ctx.ellipse(0, -14, HR, 40, 0, 0, TAU); ctx.fill(); ctx.restore();
    } else {
      // cheeks
      ctx.fillStyle = C.cheek; ctx.globalAlpha = .6;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 30 + fx * .8, 16 + fy * .6, 9, 5.5, 0, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      // brows
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5;
      for (const s of [-1, 1]) {
        const bx = s * 19 + fx, by = -20 + fy - P.br;
        ctx.beginPath();
        ctx.moveTo(bx - 8, by + (s < 0 ? -P.ba * .25 : P.ba * .25));
        ctx.lineTo(bx + 8, by + (s < 0 ? P.ba * .25 : -P.ba * .25));
        ctx.stroke();
      }
      eye(ctx, -19 + fx, -2 + fy, P.eyes, P);
      eye(ctx, 19 + fx, -2 + fy, P.eyesR || P.eyes, P);
      mouth(ctx, fx * 1.05, 24 + fy * .8, P);
    }
    if (P.hat > 6) drawTuft(ctx);
    ctx.save(); ctx.translate(P.hatX, -P.hat); ctx.rotate(P.hatR * R);
    // bucket hat
    ctx.beginPath(); ctx.ellipse(0, -32, 72, 15, 0, 0, TAU); blob(ctx, C.hatD, 5);
    ctx.beginPath(); ctx.moveTo(-46, -34); ctx.bezierCurveTo(-46, -86, 46, -86, 46, -34); ctx.closePath(); blob(ctx, C.hat, 5);
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(-45, -46, 90, 10); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function drawTuft(ctx) {
    ctx.beginPath(); ctx.moveTo(-34, -38); ctx.quadraticCurveTo(-20, -66, -4, -46); ctx.quadraticCurveTo(8, -70, 20, -44); ctx.quadraticCurveTo(34, -60, 36, -36);
    ctx.quadraticCurveTo(0, -30, -34, -38); blob(ctx, '#4a3226', 4);
  }

  function torso(ctx, P) {
    const top = SH_Y - 10 + P.sh;
    ctx.beginPath();
    ctx.moveTo(-SH_X - 4, top + 6); ctx.quadraticCurveTo(-SH_X - 2, top - 4, -18, top - 4);
    ctx.lineTo(18, top - 4); ctx.quadraticCurveTo(SH_X + 2, top - 4, SH_X + 4, top + 6);
    ctx.lineTo(42, HIP + 6); ctx.quadraticCurveTo(0, HIP + 14, -42, HIP + 6); ctx.closePath();
    blob(ctx, C.hood, 5);
    // hem
    ctx.beginPath(); ctx.moveTo(-41, HIP - 2); ctx.quadraticCurveTo(0, HIP + 6, 41, HIP - 2);
    ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    if (!P.back) {
      // pocket
      ctx.beginPath(); ctx.moveTo(-24, HIP - 6); ctx.lineTo(-18, HIP - 34); ctx.lineTo(18, HIP - 34); ctx.lineTo(24, HIP - 6);
      ctx.fillStyle = C.hoodD; ctx.fill(); ctx.stroke();
      // strings
      ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 8, top + 4); ctx.lineTo(s * 9, top + 34); ctx.strokeStyle = C.ink; ctx.stroke();
        ctx.beginPath(); ctx.arc(s * 9, top + 37, 3, 0, TAU); ctx.fillStyle = C.white; ctx.fill(); ctx.stroke();
      }
    } else {
      // hood on back
      ctx.beginPath(); ctx.moveTo(-26, top - 2); ctx.quadraticCurveTo(0, top + 46, 26, top - 2); ctx.fillStyle = C.hoodD; ctx.fill();
      ctx.lineWidth = 3; ctx.stroke();
    }
  }

  function fx(ctx, P) {
    const t = P.t, f = P.fx; if (!f) return;
    ctx.save(); ctx.lineCap = 'round';
    const hx = 0, hy = HEAD - P.y * 0;
    const heart = (x, y, s, a) => {
      ctx.globalAlpha = a; ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8); ctx.bezierCurveTo(8, -16, 14, -4, 0, 6);
      ctx.fillStyle = '#ff4f6d'; ctx.fill(); ctx.lineWidth = 3 / s; ctx.strokeStyle = C.ink; ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1;
    };
    if (f === 'hearts') for (let i = 0; i < 3; i++) { const p = (t + i / 3) % 1; heart(-60 + i * 55 + S(p) * 8, hy - 70 - p * 80, 1.1, Math.sin(Math.PI * p)); }
    if (f === 'notes') for (let i = 0; i < 2; i++) {
      const p = (t * 2 + i / 2) % 1; ctx.globalAlpha = Math.sin(Math.PI * p);
      ctx.save(); ctx.translate(40 + p * 30, hy + 10 - p * 70); ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.ellipse(0, 0, 7, 5, -.4, 0, TAU); ctx.fill(); ctx.fillRect(5, -26, 3, 26); ctx.fillRect(5, -26, 12, 5); ctx.restore();
    }
    if (f === 'shock' || f === 'steam') {
      ctx.strokeStyle = f === 'steam' ? '#ffffff' : C.ink; ctx.lineWidth = 5;
      const k = .6 + .4 * Math.abs(S(t, 4));
      for (const a of [-2.3, -1.57, -.84]) {
        ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * 92, hy - 20 + Math.sin(a) * 92);
        ctx.lineTo(hx + Math.cos(a) * (92 + 22 * k), hy - 20 + Math.sin(a) * (92 + 22 * k)); ctx.stroke();
      }
      if (f === 'steam') for (const s of [-1, 1]) {
        const p = (t * 2 + (s > 0 ? .5 : 0)) % 1; ctx.globalAlpha = 1 - p;
        ctx.beginPath(); ctx.arc(s * 70, hy - 50 - p * 40, 10 + p * 10, 0, TAU); ctx.fillStyle = '#f2f2f2'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    if (f === 'sweat') {
      const p = (t * 2) % 1; ctx.globalAlpha = 1 - p * .6;
      ctx.save(); ctx.translate(62, hy - 30 + p * 30);
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(9, 2, 0, 6); ctx.quadraticCurveTo(-9, 2, 0, -12);
      ctx.fillStyle = '#7fd3ff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke(); ctx.restore();
    }
    if (f === 'speed') {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.globalAlpha = .7;
      for (let i = 0; i < 4; i++) { const p = (t * 2 + i / 4) % 1; const y = -230 + i * 50; ctx.beginPath(); ctx.moveTo(-90 - p * 60, y); ctx.lineTo(-130 - p * 60, y); ctx.stroke(); }
    }
    if (f === 'ha') {
      ctx.font = '800 30px "Fredoka", "Arial Rounded MT Bold", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 2; i++) { const p = (t * 1.5 + i / 2) % 1; ctx.globalAlpha = Math.sin(Math.PI * p);
        const x = (i ? 1 : -1) * (80 + p * 20), y = hy - 40 - p * 50; ctx.strokeText('HA', x, y); ctx.fillText('HA', x, y); }
    }
    if (f === 'q') {
      ctx.font = '800 54px "Fredoka", "Arial Rounded MT Bold", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = C.ink; ctx.fillStyle = '#ffd23f';
      const y = hy - 100 + S(t) * 5; ctx.strokeText('?', 64, y); ctx.fillText('?', 64, y);
    }
    if (f === 'sparkle' || f === 'bang') {
      const big = f === 'bang';
      const pts = big ? [[150, -70]] : [[-80, -320], [86, -300], [100, -200]];
      pts.forEach(([x, y], i) => {
        const s = big ? 1.4 : .6 + .5 * Math.abs(S(t, 2, 0) * Math.cos(i));
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath();
        for (let k = 0; k < 8; k++) { const r = k % 2 ? 6 : 18, a = k * Math.PI / 4; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.lineWidth = 3 / s; ctx.strokeStyle = C.ink; ctx.stroke(); ctx.restore();
      });
    }
    ctx.restore();
  }

  function draw(ctx, P) {
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.translate(P.x, 0);
    // ground shadow
    const lift = Math.max(0, -P.y);
    ctx.fillStyle = 'rgba(20,20,40,.18)';
    ctx.beginPath(); ctx.ellipse(0, 4, 62 * (1 - Math.min(.6, lift / 300)), 10, 0, 0, TAU); ctx.fill();
    ctx.translate(0, P.y);
    ctx.scale(P.sx, P.sy);
    // legs (world frame)
    for (const side of [-1, 1]) {
      const L = side < 0 ? P.lL : P.rL, Ls = side < 0 ? P.lLs : P.rLs;
      const h = limb(ctx, side * 16, HIP, L[0], L[1], TH, SH, side, 16, C.pants, Ls[0], Ls[1]);
      shoe(ctx, h.hx, h.hy - 4, Math.sign(Math.sin(h.ang)) || side);
    }
    // body frame
    ctx.translate(0, HIP); ctx.rotate(P.rot * R); ctx.translate(0, -HIP);
    torso(ctx, P);
    ctx.save(); ctx.translate(0, HEAD + P.hy + P.sh * .4); ctx.rotate(P.head * R); headDraw(ctx, P); ctx.restore();
    for (const side of [-1, 1]) {
      const A = side < 0 ? P.lA : P.rA;
      const h = limb(ctx, side * SH_X, SH_Y + P.sh, A[0], A[1], UP, FO, side, 14, C.hood);
      if (side > 0 && P.prop === 'hammer') hammer(ctx, h);
      hand(ctx, h, side < 0 ? P.hl : P.hr, C.hood);
    }
    ctx.restore();
    ctx.save(); ctx.translate(P.x, P.y); fx(ctx, P); ctx.restore();
  }

  g.Pip = { moves: Object.keys(M), dur: n => M[n][0], pose, draw, colors: C };
})(typeof window !== 'undefined' ? window : globalThis);
