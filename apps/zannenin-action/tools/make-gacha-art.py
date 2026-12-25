"""ガチャの景品の絵をそろえる。2026-12-25 追加。
使い方（apps/zannenin-action で）:
  python tools/make-gacha-art.py          足りない物だけ作る（キャラ・背景・景品の表に行を足したとき）
  python tools/make-gacha-art.py --all    全部作り直す（元の絵を描き直したとき）
作る物:
  assets/gacha/th/<id>.jpg      一覧用の小さい絵（景品の表 src/gacha-prizes.js の、絵のある物すべて）
  assets/gallery/<id>.jpg       ムービーの絵（表の data.frame の時刻の1コマ。ffmpeg が要る）
  assets/gacha/ogp-<番号>.jpg   告知（headline）つきの版の絵。tools/ogp-art/<番号>/ から組む（新しい版の分は make-ogp.py も置く）
0.2.0 の告知の絵だけは、組む材料が残っていない（最初の版の OGP をそのまま置いた）ので、作り直さない。
最後に node tools/check-gacha.mjs で確かめる。
"""
import importlib.util
import json
import os
import subprocess
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('make_ogp', os.path.join(HERE, 'make-ogp.py'))
ogp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ogp)

force = sys.argv[1:] == ['--all']
if sys.argv[1:] and not force:
    raise SystemExit(__doc__)
code = ("Promise.all([import('./src/gacha-prizes.js'), import('./src/version.js')]).then(([a, b]) => "
        "console.log(JSON.stringify({ stills: a.PRIZES.filter((p) => p.data.url).map((p) => [p.id, p.data.url]), frames: a.PRIZES.filter((p) => p.data.frame != null).map((p) => [p.data.url, p.data.video, p.data.frame]), news: b.HISTORY.filter((h) => h.headline) })))")
info = json.loads(subprocess.run(['node', '-e', code], cwd=ogp.ROOT, capture_output=True, check=True).stdout.decode('utf-8'))
os.makedirs(os.path.join(ogp.ROOT, 'assets/gacha/th'), exist_ok=True)
n = 0
for news in info['news']:
    big, th = ogp.gacha_paths(f"ogp-{news['v']}")
    if os.path.exists(os.path.join(ogp.art_dir(news), 'kv.jpg')) and (force or not (os.path.exists(big) and os.path.exists(th))):
        ogp.gacha_art(news)
        n += 1
for url, video, sec in info['frames']:
    dst = os.path.join(ogp.ROOT, url)
    if force or not os.path.exists(dst):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', str(sec), '-i', os.path.join(ogp.ROOT, video), '-frames:v', '1', '-q:v', '3', '-map_metadata', '-1', dst], check=True)
        n += 1
for pid, url in info['stills']:
    _, th = ogp.gacha_paths(pid)
    src = os.path.join(ogp.ROOT, url)
    if (force and not pid.startswith('ogp-')) or not os.path.exists(th):
        if not os.path.exists(src):
            print('元の絵が無い:', url)
            continue
        ogp.gacha_thumb(Image.open(src).convert('RGB'), th)
        n += 1
print(n, '枚を作った')
