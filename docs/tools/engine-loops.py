"""Cuts four seamless engine loops, each at one engine speed, out of one real recording.

Source: https://freesound.org/people/lovretta/sounds/141240/ (Renault 19 under the bonnet, CC0).
Usage: engine-loops.py 141240.mp3 public/audio/car
Where the engine is speeding up, the piece is resampled by its own measured pitch until that pitch is level.
Prints the engine speed and loop length of each file for src/engine/carAudio.ts.
"""
import subprocess
import sys

import numpy as np

SR = 44100
src, out = sys.argv[1], sys.argv[2]
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
full = np.frombuffer(raw, np.float32)


def pitch(a, first, last_hz):
    """Firing frequency over time: the strongest line near a straight guide between two known values."""
    n, hop, ts, fs = 8192, 1024, [], []
    for i in range(0, len(a) - n, hop):
        s = np.abs(np.fft.rfft(a[i:i + n] * np.hanning(n), 65536))
        f = np.arange(len(s)) * SR / 65536
        guide = first + (last_hz - first) * (i + n / 2) / len(a)
        m = (f > guide * 0.95) & (f < guide * 1.05)
        ts.append((i + n / 2) / SR)
        fs.append(f[m][np.argmax(s[m])])
    return np.array(ts), np.array(fs)


# name, start, end, firing frequency at the start and at the end (read off a spectrogram)
for name, t0, t1, first, last_hz in [('idle', 0.1, 2.6, 28, 28), ('low', 58.5, 63.0, 83, 84), ('mid', 44.75, 46.9, 121, 157), ('high', 47.0, 49.4, 159, 193)]:
    a = full[int(t0 * SR):int(t1 * SR)].astype(np.float64)
    ts, fs = pitch(a, first, last_hz)
    deg = 1 if name in ('idle', 'low') else 3
    track = np.polyval(np.polyfit(ts, fs, deg), np.arange(len(a)) / SR)
    hz = float(np.median(track))
    phase = np.cumsum(track) / SR
    a = np.interp(np.arange(phase[0], phase[-1], hz / SR), phase, a)
    win = int(0.15 * SR)
    rms = np.sqrt(np.convolve(np.pad(a * a, win, mode='reflect'), np.ones(win) / win, 'same')[win:-win] + 1e-12)
    a *= (rms.mean() / rms) ** 0.85
    # Loop over whole engine cycles (four firings), at the length whose ends match best.
    fade = int(0.16 * SR)
    cycle = 4 * SR / hz
    best = (-2, 0)
    for k in range(int((len(a) - fade) * 0.72 / cycle), int((len(a) - fade) / cycle)):
        for d in range(-int(cycle * 0.12), int(cycle * 0.12), 4):
            length = int(k * cycle) + d
            if length + fade > len(a):
                continue
            c = np.corrcoef(a[:fade], a[length:length + fade])[0, 1]
            best = max(best, (c, length))
    corr, length = best
    t = np.linspace(0, 1, fade)
    # Matching ends add up in step, unrelated ones do not: pick the fade shape in between.
    g_in, g_out = t ** (1 - corr / 2), (1 - t) ** (1 - corr / 2)
    g_in, g_out = (x / np.sqrt(g_in ** 2 + g_out ** 2 + 2 * max(0, corr) * g_in * g_out) for x in (g_in, g_out))
    body = a[:length].copy()
    body[:fade] = a[:fade] * g_in + a[length:length + fade] * g_out
    body *= 0.13 / np.sqrt((body ** 2).mean())
    m = int(0.1 * SR)
    wave = np.clip(np.concatenate([body[-m:], body, body[:m * 2]]), -0.98, 0.98).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', f'{out}/engine_{name}.mp3'], input=wave.tobytes(), check=True)
    print(f'{name}: {hz * 30:.0f} rpm, loop {length / SR:.4f} s, ends match {corr:.2f}, pitch {fs.min():.0f}-{fs.max():.0f} Hz, peak {np.abs(wave).max():.2f}')
