# 画面全体の強い点滅を数える（1秒に3回まで）：python tools/char-pv/flash.py <動画.mp4>
# 画面の一部だけの明滅は数えない。25%以上での数え方は tools/flash-scan.py
# 画面全体の明るさ（平均）が 10% 以上変わって、もどるまでを1回とする（おおまかな数え方。場面の切り替えも数に入る）
import subprocess, sys
import numpy as np
W, H = 96, 54
rate = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', sys.argv[1]], capture_output=True, check=True, text=True).stdout.strip().strip(',').split('/')
fps = int(rate[0]) / int(rate[1]); win = max(1, round(fps))  # 1秒の窓は、動画のコマの速さに合わせる
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-vf', f'scale={W}:{H},format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
v = (np.frombuffer(raw, np.uint8).reshape(-1, W * H) / 255.0) ** 2.2
m = v.mean(1); ref, d, t = m[0], 0, []
for i, f in enumerate(m):
    if d <= 0 and f - ref > 0.1: d = 1; t.append(i); ref = f
    elif d >= 0 and ref - f > 0.1: d = -1; t.append(i); ref = f
    else: ref = max(ref, f) if d > 0 else min(ref, f) if d < 0 else ref
t = np.array(t); n = [((t >= a) & (t < a + win)).sum() / 2 for a in range(max(1, len(v) - win + 1))]
print('明暗の変わり目', len(t), '回。1秒あたりの点滅は、いちばん多い所で', max(n), '回（', round(int(np.argmax(n)) / fps, 2), '秒から）')
print('変わり目の時刻：', ' '.join(f'{x / fps:.2f}' for x in t))
