"""Records the narrator lines for the Short with Kokoro text-to-speech.
Usage: python short-voice.py lines.json out_dir
Needs: pip install kokoro-onnx soundfile, plus kokoro-v1.0.int8.onnx and voices-v1.0.bin
(from github.com/thewh1teagle/kokoro-onnx releases) in the folder named by KOKORO_MODELS.
Writes out_dir/line-NN.wav (24 kHz mono) and out_dir/voice.json with each line's text and length.
"""
import json, os, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED = os.environ.get('PIP_VOICE', 'af_heart'), float(os.environ.get('PIP_VOICE_SPEED', '1.08'))
models = os.environ.get('KOKORO_MODELS', '.')
lines = json.load(open(sys.argv[1]))
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
k = Kokoro(os.path.join(models, 'kokoro-v1.0.int8.onnx'), os.path.join(models, 'voices-v1.0.bin'))

meta = []
for i, text in enumerate(lines):
    audio, sr = k.create(text, voice=VOICE, speed=SPEED, lang='en-us')
    # trim leading and trailing silence
    loud = np.where(np.abs(audio) > .01)[0]
    if len(loud): audio = audio[max(0, loud[0] - int(.02 * sr)): loud[-1] + int(.08 * sr)]
    sf.write(os.path.join(out, f'line-{i:02d}.wav'), audio, sr)
    meta.append({'text': text, 'seconds': round(len(audio) / sr, 3)})
    print(f'{i:2d} {len(audio) / sr:4.2f}s  {text}')
json.dump({'voice': VOICE, 'speed': SPEED, 'lines': meta}, open(os.path.join(out, 'voice.json'), 'w'), indent=1)
