#!/usr/bin/env python3
"""生成したロゴ画像を、ゲーム用の素材へ切り出す（緑抜き・切り出し・縮小だけ。字の形は変えない）。

使い方: python tools/slice-logos.py
出力:
  assets/ui/logo-title.png      題名ロゴ（透過）
  assets/ui/logo-words.png/.json  技名などの筆文字（透過、1つずつ切り出して縦に並べる）
  assets/ui/fx-kanji.jpg/.json    光る筆文字（黒地のまま。ゲーム側で光を足し合わせる）
"""
import importlib.util
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('slice_sheet', os.path.join(ROOT, 'tools', 'slice-sheet.py'))
ss = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ss)

UI = os.path.join(ROOT, 'assets', 'ui')


def keyed(path):
    return ss.key_green(np.asarray(Image.open(path).convert('RGB')))


def resize_rgba(arr, s):
    """乗算済みアルファで縮小する（縁が黒ずまないように）。"""
    h, w = arr.shape[:2]
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    a = arr.astype(np.float32)
    pm = a.copy()
    pm[..., :3] *= a[..., 3:4] / 255.0
    ch = [np.asarray(Image.fromarray(pm[..., k]).resize((nw, nh), Image.LANCZOS)) for k in range(4)]
    res = np.dstack(ch)
    al = np.clip(res[..., 3], 0, 255)
    rgb = np.where(al[..., None] > 0.5, res[..., :3] * 255.0 / np.maximum(al[..., None], 1e-3), 0)
    out = np.dstack([np.clip(rgb, 0, 255), al]).round().astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return out


def trim(arr):
    ys, xs = np.nonzero(arr[..., 3] > 0)
    return arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def title(job, name, width):
    arr = trim(keyed(os.path.join(ROOT, 'imagegen', job, 'image.png')))
    arr = resize_rgba(arr, width / arr.shape[1])
    Image.fromarray(arr, 'RGBA').save(os.path.join(UI, f'{name}.png'), optimize=True)
    print(name, arr.shape[1], arr.shape[0])


def words(job, names, cols, rows, height, extras=()):
    """extras：1枚に1個だけ描いたロゴ（あとから足した言葉）。[(ジョブ名, 言葉), ...]。並びの最後に足す。"""
    rgba = keyed(os.path.join(ROOT, 'imagegen', job, 'image.png'))
    frames, dropped, _ = ss.group_frames(rgba, cols, rows)
    assert all(f is not None for f in frames), '空のコマがある'
    frames = [resize_rgba(f, height / f.shape[0]) for f in frames]
    names = list(names)
    for ejob, ename in extras:
        arr = trim(keyed(os.path.join(ROOT, 'imagegen', ejob, 'image.png')))
        frames.append(resize_rgba(arr, height / arr.shape[0]))
        names.append(ename)
    pad = 4
    W = max(f.shape[1] for f in frames) + pad * 2
    H = sum(f.shape[0] + pad * 2 for f in frames)
    sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    meta = {}
    y = 0
    for n, f in zip(names, frames):
        sheet.paste(Image.fromarray(f, 'RGBA'), (pad, y + pad))
        meta[n] = {'x': pad, 'y': y + pad, 'w': int(f.shape[1]), 'h': int(f.shape[0])}
        y += f.shape[0] + pad * 2
    sheet.save(os.path.join(UI, 'logo-words.png'), optimize=True)
    with open(os.path.join(UI, 'logo-words.json'), 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, ensure_ascii=False)
    print('logo-words', sheet.size, 'dropped', len(dropped))


def kanji(job, names, cols, rows, cell, out='fx-kanji'):
    im = Image.open(os.path.join(ROOT, 'imagegen', job, 'image.png')).convert('RGB')
    cw, ch = im.width // cols, im.height // rows
    sheet = Image.new('RGB', (cell * cols, cell * rows), (0, 0, 0))
    meta = {}
    for i, n in enumerate(names):
        c, r = i % cols, i // cols
        tile = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
        a = np.asarray(tile).max(axis=2)
        ys, xs = np.nonzero(a > 40)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        s = cell / max(cw, ch)
        sheet.paste(tile.resize((cell, cell), Image.LANCZOS), (c * cell, r * cell))
        # 字の本体（光のにじみを除いた範囲）を記録する
        meta[n] = {'x': c * cell, 'y': r * cell, 'w': cell, 'h': cell,
                   'bx': round(x0 * s), 'by': round(y0 * s), 'bw': round((x1 - x0) * s), 'bh': round((y1 - y0) * s)}
    sheet.save(os.path.join(UI, out + '.jpg'), quality=90)
    with open(os.path.join(UI, out + '.json'), 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, ensure_ascii=False)
    print(out, sheet.size)


if __name__ == '__main__':
    title('logo-title-a', 'logo-title', 1100)
    # 「残念。」はゲームオーバーの画面の見出し（2026-12-22 追加。指示文は prompts/logo-over.md）
    words('logo-skills-a', ['満足波', '昇天十字', 'お茶の時間', '大満足', '満足。', '警告'], 2, 3, 200, extras=[('logo-over-a', '残念。')])
    kanji('logo-kanji-a', ['喝', '滅', '満足', '念'], 2, 2, 512)
    # 攻撃のエフェクト（斬撃の弧・強い斬撃・打撃の閃光・衝撃の輪）
    kanji('fx-anime-a', ['slash', 'slash2', 'hit', 'ring'], 2, 2, 512, 'fx-anime')
