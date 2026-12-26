# 画面全体の強い点滅を数える（1秒に3回まで）：python tools/char-pv/flash.py <動画.mp4>
# 画面全体の明るさ（平均）が 10% 以上変わって、もどるまでを1回とする（おおまかな数え方。場面の切り替えも数に入る）
import subprocess, sys
import numpy as np
W, H = 96, 54
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-vf', f'scale={W}:{H},format=gray', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
v = (np.frombuffer(raw, np.uint8).reshape(-1, W * H) / 255.0) ** 2.2
m = v.mean(1); ref, d, t = m[0], 0, []
for i, f in enumerate(m):
    if d <= 0 and f - ref > 0.1: d = 1; t.append(i); ref = f
    elif d >= 0 and ref - f > 0.1: d = -1; t.append(i); ref = f
    else: ref = max(ref, f) if d > 0 else min(ref, f) if d < 0 else ref
t = np.array(t); n = [((t >= a) & (t < a + 60)).sum() / 2 for a in range(max(1, len(v) - 59))]
print('明暗の変わり目', len(t), '回。1秒あたりの点滅は、いちばん多い所で', max(n), '回（', round(int(np.argmax(n)) / 60, 2), '秒から）')
print('変わり目の時刻：', ' '.join(f'{x / 60:.2f}' for x in t))
