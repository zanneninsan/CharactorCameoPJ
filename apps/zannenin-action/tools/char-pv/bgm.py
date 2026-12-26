# 曲を、小節の頭で切り継いで、PVの長さにする。
#   python tools/char-pv/bgm.py <曲> <BPM> <小節1の頭（秒）> <切り出す小節：4-16,60-69> <出力.wav>
#   6つ目に「6-7.85」と書くと、出来上がりのその小節のあいだだけ、曲をこもらせて小さくする（無音の技など。省いてよい）
# 「4-16」は、小節4の頭から小節16の頭まで（0から数える）。継ぎ目は 12ミリ秒だけ重ねる。頭と終わりは、短くなめらかにする
import subprocess, sys
import numpy as np, soundfile as sf
src, bpm, head, parts, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4], sys.argv[5]
SR = 48000
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).reshape(-1, 2)
bar, X = 240 / bpm, int(0.006 * SR)
segs = [tuple(map(float, p.split('-'))) for p in parts.split(',')]
n = round(sum(b - a for a, b in segs) * bar * SR)
y = np.zeros((n + 2 * X, 2), np.float32)
at = 0.0
for a, b in segs:
    i0, i1, o = round((head + a * bar) * SR), round((head + b * bar) * SR), round(at * SR)
    lo = max(0, i0 - X); s = x[lo:i1 + X].copy()
    r = np.linspace(0, 1, 2 * X)[:, None]; s[:2 * X] *= np.sqrt(r); s[-2 * X:] *= np.sqrt(1 - r)
    p = o + (lo - (i0 - X)); y[p:p + len(s)] += s[:len(y) - p]
    at += (b - a) * bar
y = y[X:X + n]
for a, b in [tuple(map(float, p.split('-'))) for p in (sys.argv[6].split(',') if len(sys.argv) > 6 else [])]:
    F, q = np.fft.rfft(y, axis=0), np.fft.rfftfreq(len(y), 1 / SR); low = np.fft.irfft(F / (1 + (q / 260) ** 4)[:, None], len(y), axis=0) * 0.6
    t = np.arange(len(y)) / SR; k = np.clip((t - a * bar) / 0.08, 0, 1) * np.clip((b * bar - t) / 0.02, 0, 1); y = (y * (1 - k)[:, None] + low * k[:, None]).astype(np.float32)
f = int(0.25 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None]
sf.write(out, y, SR, subtype='FLOAT'); print(out, round(n / SR, 3), '秒')
