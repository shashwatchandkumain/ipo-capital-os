"""Builds the Short's soundtrack: a synthesized music bed plus cartoon sound effects.
Usage: python3 short-audio.py cues.json out.wav     (cues.json comes from render-short.cjs)
"""
import json, sys, wave
import numpy as np

SR = 44100
cues = json.load(open(sys.argv[1]))
LEN = cues['length']
N = int(LEN * SR) + SR
rng = np.random.default_rng(3)

def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=.005, dec=8.0):
    t = tt(d); return np.minimum(1, t / a) * np.exp(-t * dec)
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def osc(f, d, kind='sine'):
    t = tt(d); ph = 2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR
    if kind == 'sine': return np.sin(ph)
    if kind == 'tri': return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == 'sq': return np.tanh(3 * np.sin(ph))
    if kind == 'saw': return 2 * ((ph / (2 * np.pi)) % 1) - 1
def noise(d): return rng.uniform(-1, 1, int(d * SR))
def lp(x, a=.1):  # one-pole low-pass
    y = np.zeros_like(x); acc = 0.0; a = np.broadcast_to(a, x.shape)
    for i, v in enumerate(x): acc += a[i] * (v - acc); y[i] = acc
    return y
def hp(x, a=.1): return x - lp(x, a)
def add(buf, x, at, g=1.0):
    i = int(at * SR)
    if i >= len(buf): return
    x = x[: len(buf) - i]; buf[i:i + len(x)] += g * x

# ---------- instruments ----------
def kick():
    d = .22; t = tt(d); f = 45 + 110 * np.exp(-t * 30)
    return osc(f, d) * env(d, .002, 14)
KICK = kick()
HAT = hp(noise(.05), .5) * env(.05, .001, 70)
CLAP = lp(hp(noise(.16), .3), .5) * env(.16, .002, 22)
def bass(m, d=.24): return (osc(midi(m), d, 'sq') * .6 + osc(midi(m - 12), d) * .6) * env(d, .004, 6)
def pluck(m, d=.3): return (osc(midi(m), d, 'tri') + .3 * osc(midi(m + 12), d)) * env(d, .002, 11)
def pad(ms, d): return sum(osc(midi(m), d, 'tri') for m in ms) / len(ms) * np.minimum(1, tt(d) / .4) * np.minimum(1, (d - tt(d)) / .4)

# ---------- music ----------
BEAT = .5
music = np.zeros(N)
CHORDS = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]   # C G Am F
MK = cues['markers']
SAD = tuple(MK['sad'])
RISE = (MK['count'], MK['reveal'])
def section(t):
    if t < MK['phoneIn']: return 'intro'
    if SAD[0] <= t < SAD[1]: return 'sad'
    if RISE[0] <= t < RISE[1]: return 'rise'
    if t >= MK['reveal']: return 'big'
    return 'main'

step = BEAT / 4
for i in range(int(LEN / step)):
    t = i * step; sec = section(t)
    bar = int(t // (BEAT * 4)) % 4; ch = CHORDS[bar]; s16 = i % 16
    if sec in ('sad', 'rise'): continue
    # arpeggio
    if s16 % 2 == 0:
        note = ch[(s16 // 2) % 3] + (12 if sec == 'big' and s16 % 4 == 2 else 0)
        add(music, pluck(note + 12), t, .22)
    if sec == 'intro':
        if s16 % 8 == 0: add(music, KICK, t, .5)
        continue
    if s16 % 4 == 0: add(music, KICK, t, .9)
    if s16 % 8 == 4: add(music, CLAP, t, .5)
    if s16 % 2 == 1: add(music, HAT, t, .25)
    if s16 % 2 == 0: add(music, bass(ch[0] - 12), t, .32 if s16 % 4 == 0 else .22)
    if sec == 'big' and s16 % 4 == 0:
        lead = [72, 74, 76, 79, 76, 74, 72, 67][(i // 4) % 8]
        add(music, (osc(midi(lead), .45, 'sq') * .5 + osc(midi(lead), .45)) * env(.45, .01, 4), t, .12)

# sad part: slow minor pad
sad_len = SAD[1] - SAD[0]
for k, ms in enumerate([[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]]):
    add(music, pad(ms, sad_len / 4 + .3), SAD[0] + k * sad_len / 4, .3)
# riser into the reveal
d = RISE[1] - RISE[0]; t = tt(d)
add(music, lp(noise(d), .05 + .4 * (t / d)) * (t / d) ** 2 * 1.2 + osc(200 + 900 * (t / d) ** 2, d, 'saw') * .08 * (t / d), RISE[0])
# fade out
fade = int(.8 * SR); e = int(LEN * SR)
music[e - fade:e] *= np.linspace(1, 0, fade); music[e:] = 0

# ---------- sound effects ----------
def sfx(name):
    if name == 'pop':
        d = .09; t = tt(d); return osc(900 - 500 * t / d, d) * env(d, .001, 40) * .5
    if name == 'step':
        return lp(noise(.06), .2) * env(.06, .001, 60) * .5
    if name == 'think':
        return np.concatenate([osc(midi(84), .12) * env(.12, .002, 20), osc(midi(88), .25) * env(.25, .002, 12)]) * .35
    if name == 'whoosh':
        d = .45; t = tt(d); return lp(noise(d), .02 + .25 * np.sin(np.pi * t / d)) * np.sin(np.pi * t / d) * 1.4
    if name == 'rec':
        return osc(1320, .12) * env(.12, .002, 6) * .3
    if name == 'womp':
        out = []
        for m, d in [(55, .28), (54, .28), (53, .28), (52, .7)]:
            t = tt(d); f = midi(m) * (1 + .012 * np.sin(2 * np.pi * 6 * t))
            out.append(lp(osc(f, d, 'saw'), .15) * np.minimum(1, t / .02) * np.minimum(1, (d - t) / .05))
        return np.concatenate(out) * .5
    if name == 'bang':
        d = .35; t = tt(d); return (noise(d) * env(d, .001, 18) * .7 + osc(70 + 80 * np.exp(-t * 20), d) * env(d, .001, 9)) * .9
    if name == 'tick':
        return osc(2200, .025) * env(.025, .001, 120) * .25
    if name == 'ding':
        d = 1.2; return (osc(midi(88), d) + .6 * osc(midi(95), d) + .3 * osc(midi(100), d)) * env(d, .002, 3) * .4
    if name == 'ding2':
        d = .6; return (osc(midi(91), d) + .5 * osc(midi(98), d)) * env(d, .002, 6) * .3
    if name == 'riser':
        return np.zeros(1)
    if name == 'boing':
        d = .4; t = tt(d); f = 180 + 260 * t / d + 40 * np.sin(2 * np.pi * 14 * t)
        return osc(f, d) * env(d, .003, 5) * .55
    if name == 'confetti':
        out = np.zeros(int(.8 * SR))
        for k in range(14):
            add(out, osc(1200 + 900 * rng.random(), .05) * env(.05, .001, 60), rng.random() * .7, .25)
        return out
    if name == 'sparkle':
        out = np.zeros(int(.7 * SR))
        for k, m in enumerate([84, 88, 91, 96]): add(out, osc(midi(m), .35) * env(.35, .002, 9), k * .07, .25)
        return out
    return np.zeros(1)

fx = np.zeros(N)
for at, name in cues['sfx']:
    if at < LEN: add(fx, sfx(name), at, 1.0)

# ---------- voiceover ----------
voice = np.zeros(N)
for at, path in cues.get('voice', []):
    with wave.open(path) as w:
        sr = w.getframerate(); raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16 if w.getsampwidth() == 2 else np.int32)
        x = raw.astype(np.float64) / (32768 if w.getsampwidth() == 2 else 2 ** 31)
        if w.getnchannels() > 1: x = x.reshape(-1, w.getnchannels()).mean(1)
    x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
    add(voice, x / max(1e-6, np.abs(x).max()), at)
# duck the music under the narrator (smoothed loudness of the voice)
lvl = np.convolve(np.abs(voice), np.ones(2205) / 2205, mode='same')
duck = 1 - .55 * np.minimum(1, lvl / .05)
duck = np.convolve(duck, np.ones(4410) / 4410, mode='same')

mix = music * .55 * duck + fx * .75 * (1 - .3 * (1 - duck)) + voice * .95
mix = np.tanh(mix * 1.1)
mix = mix[: int(LEN * SR)]
mix = mix / max(1e-6, np.abs(mix).max()) * .89
pcm = (mix * 32767).astype(np.int16)
stereo = np.stack([pcm, pcm], 1)
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(stereo.tobytes())
print('audio', round(LEN, 1), 's')
