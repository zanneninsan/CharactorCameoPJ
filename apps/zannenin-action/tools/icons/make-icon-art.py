#!/usr/bin/env python3
"""プレイヤーのアイコン（ガチャの景品になるぶん）を、表 tools/icons/icons.json から作る。

使い方（apps/zannenin-action で）:
  python tools/icons/make-icon-art.py                      # 全部を _demo/icons/png/<id>.png に作り、一覧の絵 _demo/icons/sheet-*.png と、候補の表 candidates.md を作る
  python tools/icons/make-icon-art.py --only zan-tea,...   # 一部だけ（一覧の絵も、その分だけ sheet-only.png）
  python tools/icons/make-icon-art.py --release            # "status": "adopted" の行だけ、assets/icons/<id>.webp（256×256）に書き出す。
                                                          # 作り方は色のにじみを抑えた品質90（tools/make-webp.py の --sharp と同じ）。1枚 40KB まで

表の1行:
  id      …… アイコンの id（英小文字・数字・ハイフン。いちど公開したら変えない）
  char    …… だれか（zannenin など。敵・小物は foe・boss・item）
  name    …… 遊ぶ人に見せる名前（仮）
  kind    …… crop（今ある絵の切り出し）／ draw（描き起こし。もとは tools/icons/src/）
  src     …… もとの絵（apps/zannenin-action から見た場所）
  box     …… [中心x, 中心y, 1辺]。もとの絵の画素。はみ出したら止まる
  frame   …… 動きのシートのとき、何コマ目か（0から）。同じ名前の .json の枠で切り、単色か放射の地に置く
  fit     …… 透明のある絵を置く大きさ（256 に対する、長い辺の割合。省くと 0.74）
  at      …… 置く位置のずれ [x, y]（256 の画素）
  ground  …… 地の型。scene（もとの絵の背景のまま）／ flat:<色の名前>（単色）／ rays:<色の名前>（放射）
  rarity  …… 段の案（1〜4）
  need    …… 先に見せない条件（ガチャの need と同じ書き方）
  status  …… candidate（候補。合否の前）／ adopted（採用）／ hold（保留。返事待ちで、書き出さない）／ spare（予備。出来は良いが、数や似た絵の都合で外した）／ dropped（落とした。why に理由）

することは、切り出し・縮小・地の色を敷く・形式の変換だけ。色を替える・形を変える・描き足すことは、しない。
"""
import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
DEMO = ROOT / '_demo' / 'icons'
SIZE = 256
LIMIT = 40 * 1024  # 配る絵の1枚の重さの上限
SS = 3  # 地と円は3倍で描いて縮める


def table():
    return json.loads((HERE / 'icons.json').read_text(encoding='utf-8'))


def encode(im):
    spec = importlib.util.spec_from_file_location('make_webp', ROOT / 'tools' / 'make-webp.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m.encode_sharp(im, 90)


def ground(spec, colors):
    kind, _, name = spec.partition(':')
    base, lite = colors[name]
    n = SIZE * SS
    im = Image.new('RGB', (n, n), base)
    if kind == 'rays':
        d = ImageDraw.Draw(im)
        for k in range(12):
            a = math.radians(k * 30 - 7.5)
            b = math.radians(k * 30 + 7.5)
            d.polygon([(n / 2, n / 2), (n / 2 + n * math.cos(a), n / 2 + n * math.sin(a)),
                       (n / 2 + n * math.cos(b), n / 2 + n * math.sin(b))], fill=lite)
    elif kind != 'flat':
        sys.exit(f'知らない地の型: {spec}')
    return im.resize((SIZE, SIZE), Image.LANCZOS)


def make(row, colors):
    src = ROOT / row['src']
    im = Image.open(src)
    if row['ground'] == 'scene' or row['kind'] == 'draw':
        cx, cy, s = row['box']
        x0, y0 = cx - s / 2, cy - s / 2
        if x0 < 0 or y0 < 0 or x0 + s > im.width or y0 + s > im.height:
            sys.exit(f"{row['id']}: 枠が、もとの絵（{im.width}×{im.height}）からはみ出している")
        return im.convert('RGB').resize((SIZE, SIZE), Image.LANCZOS, box=(x0, y0, x0 + s, y0 + s))
    im = im.convert('RGBA')
    if 'frame' in row:
        meta = json.loads(src.with_suffix('.json').read_text(encoding='utf-8'))
        f, b = row['frame'], meta['bbox'][row['frame']]
        x = f % meta['cols'] * meta['cw'] + b['x']
        y = f // meta['cols'] * meta['ch'] + b['y']
        im = im.crop((x, y, x + b['w'], y + b['h']))
    if 'box' in row:
        cx, cy, s = row['box']
        im = im.crop((round(cx - s / 2), round(cy - s / 2), round(cx + s / 2), round(cy + s / 2)))
    k = SIZE * row.get('fit', 0.74) / max(im.size)
    # 透明のふちの色がにじまないよう、透明度を掛けた色で縮める
    im = im.convert('RGBa').resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS).convert('RGBA')
    out = ground(row['ground'], colors)
    dx, dy = row.get('at', [0, 0])
    out.paste(im, (round((SIZE - im.width) / 2 + dx), round((SIZE - im.height) / 2 + dy)), im)
    return out


def disc(im, d):
    """一覧の絵のために、ゲームで出る形（丸）に切って、d ピクセルに縮める"""
    m = Image.new('L', (d * 4, d * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, d * 4 - 1, d * 4 - 1), fill=255)
    out = im.resize((d, d), Image.LANCZOS).convert('RGBA')
    out.putalpha(m.resize((d, d), Image.LANCZOS))
    return out


def sheet(rows, icons, path, cols=5):
    """1枠：256（丸の線を重ねる）＋ 56・28 の丸を、暗い行・選んだ行（金）・明るい地の上に"""
    font = ImageFont.truetype('C:/Windows/Fonts/meiryob.ttc', 15)
    small = ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc', 13)
    cw, ch = 380, 322
    W, H = cols * cw, math.ceil(len(rows) / cols) * ch
    s = Image.new('RGB', (W, H), '#2a2530')
    d = ImageDraw.Draw(s)
    for n, r in enumerate(rows):
        x, y = n % cols * cw + 10, n // cols * ch + 8
        kind = '描き起こし' if r['kind'] == 'draw' else '切り出し'
        d.text((x, y), f"{r['id']}　{r['name']}", font=font, fill='#ffd84a')
        d.text((x, y + 21), f"{kind}　{'★' * r['rarity']}{'　先に見せない' if r.get('need') else ''}{'　保留' if r.get('status') == 'hold' else ''}", font=small, fill='#e8e0ee')
        im = icons[r['id']]
        s.paste(im, (x, y + 42))
        d.ellipse((x, y + 42, x + 255, y + 42 + 255), outline='#ffffff')
        for k, bg in enumerate(('#151217', '#d4a72c', '#f4efe6')):
            bx, by = x + 264, y + 42 + k * 86
            d.rectangle((bx, by, bx + 100, by + 82), fill=bg)
            for size, ox in ((56, 5), (28, 66)):
                c = disc(im, size)
                s.paste(c, (bx + ox, by + 41 - size // 2), c)
    path.parent.mkdir(parents=True, exist_ok=True)
    s.save(path)
    print(path.relative_to(ROOT), f'{len(rows)}点')


CHARS = {'zannenin': '残念院さん', 'mahou': '魔法少女', 'erise': 'エリセ', 'hanabi': 'はなび', 'upa': 'うーぱ', 'nike': 'AIニケちゃん',
         'oto': 'おと', 'niku': '大鹿ニク', 'vanilla': 'バニラ', 'non': 'ノン', 'fio': 'フィオ', 'foe': '敵', 'boss': 'ボス', 'item': '小物'}


def listing(rows, path):
    """候補の一覧の表（人が読む物）。落とした物は、理由と一緒に下へ"""
    head = ['| id | キャラ | 名前 | 種類 | もとの絵 | 段 | 先に見せない |', '|---|---|---|---|---|---|---|']
    group = {'adopted': [], 'candidate': [], 'hold': []}
    title = {'adopted': '採る', 'candidate': '合否の前', 'hold': '保留（返事待ち。assets に入れない）'}
    drop = ['## 落とす（予備をふくむ）', '', '| id | 種類 | もとの絵 | 理由 |', '|---|---|---|---|']
    for r in rows:
        kind = '描き起こし' if r['kind'] == 'draw' else '切り出し'
        src = r['src'] + (f"（{r['frame'] + 1}コマ目）" if 'frame' in r else '')
        status = r.get('status', 'candidate')
        if status in ('dropped', 'spare'):
            drop.append(f"| {r['id']} | {kind} | {src} | {'予備：' if r['status'] == 'spare' else ''}{r['why']} |")
        else:
            group[status].append(f"| {r['id']} | {CHARS[r['char']]} | {r['name']} | {kind} | {src} | {'★' * r['rarity']} | {r.get('need', '')} |")
    out = ['# アイコンの候補', '', '表の元は tools/icons/icons.json。名前と段は、どれも仮。', '']
    for k, some in group.items():
        if some:
            out += [f'## {title[k]}：{len(some)}点', '', *head, *some, '']
    path.write_text('\n'.join(out + drop) + '\n', encoding='utf-8')
    print(path.relative_to(ROOT))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only')
    ap.add_argument('--release', action='store_true')
    a = ap.parse_args()
    t = table()
    rows = [r for r in t['icons'] if r.get('status', 'candidate') != 'dropped']
    ids = [r['id'] for r in t['icons']]
    if len(ids) != len(set(ids)):
        sys.exit('同じ id が2つある')
    if a.only:
        want = a.only.split(',')
        rows = [r for r in rows if r['id'] in want]
        if len(rows) != len(want):
            sys.exit('--only に、表に無い id か、落とした id がある')
    if a.release:
        out = ROOT / 'assets' / 'icons'
        out.mkdir(parents=True, exist_ok=True)
        for r in rows:
            if r.get('status') == 'adopted':
                p = out / f"{r['id']}.webp"
                data = encode(make(r, t['colors']))
                if len(data) > LIMIT:
                    sys.exit(f"{r['id']}: {len(data) / 1024:.1f}KB は、上限を超えている")
                p.write_bytes(data)
                print(p.relative_to(ROOT), f'{len(data) / 1024:.1f}KB')
        return
    (DEMO / 'png').mkdir(parents=True, exist_ok=True)
    icons = {}
    for r in rows:
        icons[r['id']] = make(r, t['colors'])
        icons[r['id']].save(DEMO / 'png' / f"{r['id']}.png")
    if a.only:
        sheet(rows, icons, DEMO / 'sheet-only.png')
        return
    order = list(CHARS)
    rows.sort(key=lambda r: order.index(r['char']))
    spare = [r for r in rows if r.get('status') == 'spare']
    for kind in ('crop', 'draw'):
        some = [r for r in rows if r['kind'] == kind and r not in spare]
        if some:
            sheet(some, icons, DEMO / f'sheet-{kind}.png')
    if spare:
        sheet(spare, icons, DEMO / 'sheet-spare.png')
    listing(t['icons'], DEMO / 'candidates.md')


if __name__ == '__main__':
    main()
