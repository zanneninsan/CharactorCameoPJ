# 切り替えの時刻と、曲の音の立ち上がりのずれを測る：python tools/char-pv/beat.py <bgm.wav> <shotsフォルダ>
import glob, json, sys
import numpy as np, soundfile as sf
x, sr = sf.read(sys.argv[1]); x = x.mean(1); H = 240
fr = np.lib.stride_tricks.sliding_window_view(np.pad(x, (512, 512)), 1024)[::H] * np.hanning(1024)
S = np.log1p(200 * np.abs(np.fft.rfft(fr))); on = np.maximum(0, np.diff(S, axis=0)).sum(1); med = np.median(on)
for f in sorted((json.load(open(p, encoding='utf8')) for p in glob.glob(sys.argv[2] + '/*.json') if '-old-' not in p), key=lambda s: s['from']):
    t = f['from'] / 60; i = int(t * sr / H); lo = max(0, i - 16); w = on[lo:i + 17]
    k = lo + int(w.argmax()); print(f"{f['id']:3s} 切替 {t:6.3f}秒  音の立ち上がりとの差 {((k + 1) * H / sr - t) * 1000:+5.0f}ミリ秒  強さ {w.max() / med:4.1f}倍")
