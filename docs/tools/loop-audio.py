"""Cuts a seamless loop out of a recording.

Usage: loop-audio.py in.wav out.mp3 start length [fade]
The tail is cross-faded into the head, and the loop is written with a repeated margin on both sides,
because MP3 adds silence at the ends. Play it with loopStart = 0.1 and loopEnd = 0.1 + (length - fade).
"""
import subprocess
import sys

import numpy as np

SR = 44100
src, out, start, length = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
fade = float(sys.argv[5]) if len(sys.argv) > 5 else 0.12
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32)[int(start * SR):int((start + length) * SR)].copy()
# Even out slow loudness changes so the repeat is not heard as pumping.
win = int(0.12 * SR)
rms = np.sqrt(np.convolve(np.pad(a * a, win, mode='reflect'), np.ones(win) / win, 'same')[win:-win] + 1e-9)
a *= (rms.mean() / rms) ** 0.8
n = int(fade * SR)
t = np.linspace(0, np.pi / 2, n)
body = a[n:].copy()
body[-n:] = body[-n:] * np.cos(t) + a[:n] * np.sin(t)
body *= 0.11 / np.sqrt((body ** 2).mean())
m = int(0.1 * SR)
full = np.clip(np.concatenate([body[-m:], body, body[:m * 2]]), -0.98, 0.98).astype(np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '80k', out], input=full.tobytes(), check=True)
print(out, 'loop', round(len(body) / SR, 4), 's')
