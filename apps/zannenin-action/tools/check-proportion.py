#!/usr/bin/env python3
"""自機の動きの絵の、体の大きさ・頭の大きさ・頭身が、ポーズでそろっているかを測る（絵には手を入れない）。

ゲームの画面に出る大きさ（背丈 standH × シートごとの倍率 rel × コマごとの補正 frameRel）に直してから比べる。
基準は、立ち姿（p-move の1・2コマ目）と待機（p-idle）の、中央の値。

使い方（apps/zannenin-action で）:
  python tools/check-proportion.py niku                 表（markdown）と比べ絵を imagegen/proportion-out/ に出す
  python tools/check-proportion.py niku --mark          頭の印を付けるための、目盛り入りの拡大図を出す（1シート1枚）
  python tools/check-proportion.py niku --tag before    出すファイルの名前に、しるしを付ける（直す前・あとの比べに）
  python tools/check-proportion.py niku --check         めやすを外れたコマがあれば、終了コード1（採用の前の検査）
  python tools/check-proportion.py zannenin --prompt    生成の指示文に入れる「体つきの比率」を、設定画と立ち姿の実測から書き出す
  python tools/check-proportion.py niku --parts         頭の大きさをそろえて並べた絵を出す（体のつり合いを見る。しゃがみも比べられる）

印は、自動では当てにならないので、--mark の図を目で見て tools/proportion-heads.json に書く。
値は、そのコマの切り出しの中の位置（左上からの画素）で、head は [てっぺんx, y, あごx, y]、body は [またx, y, ひざx, y, かかとx, y]。
  - てっぺんは髪の丸みの頂点（飛び出した毛・耳・飾り・帽子は入れない）。頭が傾いた絵は、傾きに沿って測る。
  - また は、両脚の付け根の合わさる所。ひざ・かかとは、まっすぐに近いほうの脚で、すねの幅のまん中と、靴底のかかと寄り。
  - 顔が隠れる、脚が手前・奥へ曲がって短く見える（しゃがみなど）、額で隠れるなど、測れないコマは null。
  - "limb"（任意）は [肩x, y, ひじx, y, 手首x, y, ひざx, y, かかとx, y]。body を測れないしゃがみ・ダウンなどで、腕とすねの長さを比べるために付ける。
    見えない部分は、その2点・3点を null にする。比べる元として、立ち姿（p-idle か p-move の1コマ目）にも必ず付ける。
  - キャラの "_settei" は {"tou": 設定画の頭身}。設定画の全身（頭のてっぺん〜かかと）÷ 頭（てっぺん〜あご）。
  - ゲームで出ないコマ（ほかの絵に差し替えた技など）は、番号（0から）を "unused" に書くと、合否に入らない。
  - 絵を切り出し直して大きさが変わったら、印は古くなる（sum で分かる）。付け直す。

比べ絵の見方：1段が1シート。足もと（ゲームが絵を置く高さ）の線の上に、画面での大きさの zoom 倍で並ぶ。
赤い線が頭、緑の折れ線が体の印、青い点線が立ち姿の背丈。下の「頭」「体」は、頭の大きさと、のばした背丈の、立ち姿との比。めやすの外は赤字。
"""
import argparse
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
HEADS = ROOT / 'tools' / 'proportion-heads.json'
OUT = ROOT / 'imagegen' / 'proportion-out'
# 合否のめやす（仮。根拠は docs/new-character-art-guide.md の8章）
FRAME_TOL = 0.12   # 1コマの頭の大きさが、立ち姿からずれてよい幅
TOU_TOL = 0.12     # シートの中央の頭身が、立ち姿からずれてよい幅（倍率では直らない。外れたら描き直し）
SHEET_TOL = {'dr': 0.08, 'lr': 0.05}   # シートの中央の値が、立ち姿からずれてよい幅（dr＝頭、lr＝のばした背丈。頭は、あごの傾きで数％動くので広め）

JS = """
import { CHARACTERS, HIDDEN_CHARS } from './src/characters.js';
console.log(JSON.stringify([...CHARACTERS, ...HIDDEN_CHARS].map((c) => ({
  id: c.id, key: c.key, name: c.name, standH: c.standH, rel: c.rel, frameRel: c.frameRel || {},
  sheets: ['p-move', 'p-run', 'p-attack', 'p-attack2', 'p-attack3', 'p-special', ...(c.sheets || []), ...(c.optSheets || [])],
}))));
"""

# 必須の6枚とつなぎの、コマの役割（並びは全キャラ共通。docs/new-character-art-guide.md の5章）
ROLES = {
    'p-move': ['立ち', '立ち2', '跳び上昇', '跳び下降', 'しゃがみ', 'ダッシュ', 'やられ', 'ダウン'],
    'p-run': ['接地', '通過', '空中', '接地2', '通過2', '空中2'],
    'p-attack': ['1段構え', '1段当', '2段当', '4段当', '打上当', '空中当', '急降下', '3段当'],
    'p-attack2': ['1段後', '2段構え', '2段後', '3段構え', '3段後', '4段ため', '打上構え', '空中構え'],
    'p-attack3': ['斜上構え', '斜上当', '斜上後', '蹴り着地', '空斜構え', '空斜当', '蹴り構え', '飛び蹴り'],
    'p-special': ['弾1', '弾2', '必殺ため', '超必殺', '必殺2', '超前ぶり', '回復', '勝利'],
    'p-trans': ['走りだし', 'ブレーキ', '立ち直り', '振り向き', '踏み切り', '頂点', '二段跳び', '立ち上がり'],
}


def font(n):
    for f in ('YuGothB.ttc', 'meiryob.ttc', 'msgothic.ttc', 'arial.ttf'):
        try:
            return ImageFont.truetype(f, n)
        except OSError:
            pass
    return ImageFont.load_default()


def load_chars():
    r = subprocess.run(['node', '--input-type=module', '-e', JS], cwd=ROOT, capture_output=True, encoding='utf-8')
    if r.returncode:
        sys.exit(r.stderr)
    return {c['id']: c for c in json.loads(r.stdout)}


class Sheet:
    def __init__(self, char, name, folder=None):
        d = Path(folder) if folder else ROOT / 'assets' / 'sprites' / (char['key'] or '')
        self.path = d / f'{name}.png'
        self.ok = self.path.exists()
        if not self.ok:
            return
        self.name = name
        self.sum = hashlib.sha1(self.path.read_bytes()).hexdigest()[:10]
        self.img = Image.open(self.path).convert('RGBA')
        self.m = json.loads((d / f'{name}.json').read_text(encoding='utf-8'))

    def cell(self, i):
        m = self.m
        x, y = (i % m['cols']) * m['cw'], (i // m['cols']) * m['ch']
        return self.img.crop((x, y, x + m['cw'], y + m['ch']))


def role(sheet, i):
    r = ROLES.get(sheet)
    return r[i] if r and i < len(r) else ''


def tick(d, a, b, col, arm, w):
    """a から b への線と、両端の直角の短い線。"""
    d.line((*a, *b), fill=col, width=w)
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy) or 1
    for px, py in (a, b):
        d.line((px - dy / n * arm, py + dx / n * arm, px + dy / n * arm, py - dx / n * arm), fill=col, width=w)


def mark_sheets(char, sheets, out, marks):
    """目盛り入りの拡大図。黄の数字が、切り出しの中の位置（画素）。"""
    for s in sheets:
        m = s.m
        z = 2.0
        f = font(15)
        cw, ch = int(m['cw'] * z), int(m['ch'] * z)
        cols = m['cols']
        im = Image.new('RGB', (cw * cols, ch * math.ceil(m['n'] / cols)), (90, 90, 96))
        d = ImageDraw.Draw(im)
        for i in range(m['n']):
            ox, oy = (i % cols) * cw, (i // cols) * ch
            c = s.cell(i).resize((cw, ch), Image.LANCZOS)
            im.paste(c, (ox, oy), c)
            for v in range(0, m['ch'], 10):
                big = v % 50 == 0
                d.line((ox, oy + v * z, ox + cw, oy + v * z), fill=(255, 230, 60) if big else (120, 120, 126), width=1)
                if big:
                    d.text((ox + 2, oy + v * z + 1), str(v), fill=(255, 255, 0), font=f)
            for v in range(0, m['cw'], 50):
                d.line((ox + v * z, oy, ox + v * z, oy + ch), fill=(90, 200, 255), width=1)
                d.text((ox + v * z + 2, oy + 16), str(v), fill=(120, 220, 255), font=f)
            c2 = c.copy()
            c2.putalpha(c.getchannel('A').point(lambda a: int(a * 0.72)))
            im.paste(c2, (ox, oy), c2)
            d.rectangle((ox, oy, ox + cw - 1, oy + ch - 1), outline=(255, 90, 90))
            d.text((ox + cw - 110, oy + 4), f'{i + 1} {role(s.name, i)}', fill=(255, 255, 255), font=f)
            mk = marks.get(s.name, {}).get('head', [])
            if i < len(mk) and mk[i]:
                x0, y0, x1, y1 = mk[i]
                d.line((ox + x0 * z, oy + y0 * z, ox + x1 * z, oy + y1 * z), fill=(255, 0, 0), width=3)
            bd = marks.get(s.name, {}).get('body', [])
            if i < len(bd) and bd[i] and i < len(mk) and mk[i]:
                P = [(mk[i][2], mk[i][3])] + [tuple(bd[i][k:k + 2]) for k in (0, 2, 4)]
                d.line([(ox + x * z, oy + y * z) for x, y in P], fill=(0, 255, 120), width=3)
        p = out / f'{char["id"]}-mark-{s.name}.png'
        im.save(p)
        print(p)
        # 頭だけの拡大（6倍。印を付けたあとの確かめ用）
        mk, Z, R = marks.get(s.name, {}).get('head', []), 6, 44
        if not any(mk):
            continue
        im = Image.new('RGB', (R * 2 * Z * 4, R * 2 * Z * math.ceil(m['n'] / 4)), (90, 90, 96))
        d = ImageDraw.Draw(im)
        for i in range(m['n']):
            if i >= len(mk) or not mk[i]:
                continue
            ox, oy = (i % 4) * R * 2 * Z, (i // 4) * R * 2 * Z
            x0, y0, x1, y1 = mk[i]
            L, T = round((x0 + x1) / 2) - R, round((y0 + y1) / 2) - R
            c = s.cell(i).crop((L, T, L + 2 * R, T + 2 * R)).resize((R * 2 * Z, R * 2 * Z), Image.LANCZOS)
            im.paste(c, (ox, oy), c)
            for v in range(T - T % 10 + 10, T + 2 * R, 10):
                d.line((ox, oy + (v - T) * Z, ox + 14, oy + (v - T) * Z), fill=(255, 230, 60), width=2)
                d.text((ox + 16, oy + (v - T) * Z - 9), str(v), fill=(255, 255, 0), font=f)
            for v in range(L - L % 10 + 10, L + 2 * R, 10):
                d.line((ox + (v - L) * Z, oy, ox + (v - L) * Z, oy + 10), fill=(120, 220, 255), width=2)
                d.text((ox + (v - L) * Z - 10, oy + 12), str(v), fill=(120, 220, 255), font=f)
            tick(d, *[(ox + (x - L) * Z, oy + (y - T) * Z) for x, y in ((x0, y0), (x1, y1))], (255, 0, 0), 90, 2)
            d.rectangle((ox, oy, ox + R * 2 * Z - 1, oy + R * 2 * Z - 1), outline=(255, 90, 90))
            d.text((ox + 60, oy + R * 2 * Z - 24), f'{i + 1} {role(s.name, i)}', fill=(255, 255, 255), font=f)
        p = out / f'{char["id"]}-head-{s.name}.png'
        im.save(p)
        print(p)


def parts(h, P, limb):
    """頭の長さを1としたときの、胴・脚・腕・すねの長さ。"""
    out = dict.fromkeys(('torso', 'leg', 'thigh', 'arm', 'shin'))
    H = math.dist(h[:2], h[2:]) if h else 0
    if not H:
        return out
    if P:
        out['torso'] = math.dist(P[1], P[2]) / H
        out['leg'] = (math.dist(P[2], P[3]) + math.dist(P[3], P[4])) / H
        out['thigh'] = math.dist(P[2], P[3]) / H
        out['shin'] = math.dist(P[3], P[4]) / H
    if limb:
        if None not in limb[:6]:
            out['arm'] = (math.dist(limb[0:2], limb[2:4]) + math.dist(limb[2:4], limb[4:6])) / H
        if None not in limb[6:10]:
            out['shin'] = math.dist(limb[6:8], limb[8:10]) / H
    return out


def measure(char, sheets, marks):
    base = next(s for s in sheets if s.name == 'p-move')
    s0 = char['standH'] / base.m['bbox'][0]['h']
    rows = []
    for s in sheets:
        mk = marks.get(s.name, {})
        if mk and mk.get('sum') != s.sum:
            print(f'注意: {s.name} の印は、いまの絵のものではない（絵が変わっている）。付け直す', file=sys.stderr)
        for i in range(s.m['n']):
            fr = (char['frameRel'].get(s.name) or {})
            k = s0 * (char['rel'].get(s.name) or 1) * (fr.get(str(i)) or 1)
            b = s.m['bbox'][i]
            h = (mk.get('head') or [])
            h = h[i] if i < len(h) else None
            bd = mk.get('body') or []
            bd = bd[i] if h and i < len(bd) else None
            P = [h[0:2], h[2:4], bd[0:2], bd[2:4], bd[4:6]] if bd else None
            rows.append({'sheet': s.name, 'i': i, 'k': k, 'used': i not in mk.get('unused', []), 'h': b['h'] * k, 'lift': (s.m['ay'] - b['y'] - b['h']) * k,
                         'mark': h, 'body': bd, 'head': math.dist(h[:2], h[2:]) * k if h else None,
                         'len': sum(math.dist(P[j], P[j + 1]) for j in range(4)) * k if P else None,
                         **parts(h, P, ((mk.get('limb') or []) + [None] * s.m['n'])[i])})
    # 基準：立ち姿（p-move の1・2コマ目）と待機（p-idle）の、中央の値
    st = [r for r in rows if (r['sheet'] == 'p-move' and r['i'] < 2) or r['sheet'] == 'p-idle']
    mid = lambda key: float(np.median([r[key] for r in st if r[key]] or [0]))
    b0 = {k: mid(k) for k in ('h', 'head', 'len')}
    rows[0]['base'] = b0
    for r in rows:
        r['hr'] = r['h'] / b0['h']
        r['dr'] = r['head'] / b0['head'] if r['head'] and b0['head'] else None
        r['lr'] = r['len'] / b0['len'] if r['len'] and b0['len'] else None
        r['tou'] = r['len'] / r['head'] if r['len'] else None
    # 頭の長さで割った比（倍率に左右されない）を、立ち姿と比べる
    for key, to in (('tou', 'touR'), ('torso', 'torsoR'), ('leg', 'legR'), ('arm', 'armR'), ('shin', 'shinR')):
        v = [r[key] for r in st if r[key]]
        m = float(np.median(v)) if v else None
        b0[key] = m
        for r in rows:
            r[to] = r[key] / m if r[key] and m else None
    return rows


def verdict(rows):
    """めやすの外：（シート, コマ（None はシートの中央）, 何の, 値）。"""
    bad = []
    rows = [r for r in rows if r['used']]
    for s in dict.fromkeys(r['sheet'] for r in rows):
        v = [r['touR'] for r in rows if r['sheet'] == s and r['touR']]
        if v and abs(float(np.median(v)) - 1) > TOU_TOL:
            bad.append((s, None, '頭身（倍率では直らない）', float(np.median(v))))
    for key, what in (('dr', '頭'), ('lr', 'のばした背丈')):
        for s in dict.fromkeys(r['sheet'] for r in rows):
            v = [r[key] for r in rows if r['sheet'] == s and r[key]]
            if v and abs(float(np.median(v)) - 1) > SHEET_TOL[key]:
                bad.append((s, None, what, float(np.median(v))))
        bad += [(r['sheet'], r['i'], what, r[key]) for r in rows if r[key] and abs(r[key] - 1) > FRAME_TOL]
    return bad


def table(char, rows):
    pc = lambda v: f'{v:.0%}' if v else '―'
    star = lambda v: '★' if v and abs(v - 1) > FRAME_TOL else ''
    b0 = rows[0]['base']
    L = [f'# {char["name"]}（{char["id"]}）の、ポーズごとの大きさ', '',
         f'- 基準は、立ち姿（`p-move` の1・2コマ目）と待機（`p-idle`）の中央の値。画面での背丈 {char["standH"]}px、頭 {b0["head"]:.1f}px、頭身 {b0["len"] / b0["head"] if b0["head"] else 0:.2f}。どれもゲームの論理座標（1280×720）',
         '- 頭＝頭のてっぺん〜あご。のばした背丈＝頭＋あご→また→ひざ→かかとの折れ線（しゃがみ・前傾でも、体の大きさを比べられる）。頭身＝のばした背丈÷頭',
         '- 外枠の高さ＝絵の外枠（上げた腕・武器・髪も入る。姿勢で変わるので、合否には使わない）',
         f'- めやす：1コマ±{FRAME_TOL:.0%}（外れは★）、シートの中央は、頭±{SHEET_TOL["dr"]:.0%}・のばした背丈±{SHEET_TOL["lr"]:.0%}。―は、隠れる・奥行きで縮むなどで測れないコマ', '',
         '| シート | 倍率 | 頭（中央） | 頭（最小〜最大） | のばした背丈（中央） | のばした背丈（最小〜最大） | 頭身（中央） |', '| --- | --- | --- | --- | --- | --- | --- |']
    for s in dict.fromkeys(r['sheet'] for r in rows):
        rs = [r for r in rows if r['sheet'] == s and r['used']]
        c = []
        for key in ('dr', 'lr'):
            v = [r[key] for r in rs if r[key]]
            c += [f'{np.median(v):.0%}', f'{min(v):.0%}〜{max(v):.0%}'] if v else ['―', '―']
        t = [r['tou'] for r in rs if r['tou']]
        L.append(f'| `{s}` | {char["rel"].get(s, 1)} | ' + ' | '.join(c) + f' | {f"{np.median(t):.2f}" if t else "―"} |')
    L += ['', '| シート | コマ | 役割 | 頭 | のばした背丈 | 頭身 | 外枠の高さ | 足の浮きpx |', '| --- | --- | --- | --- | --- | --- | --- | --- |']
    for r in rows:
        L.append(f'| `{r["sheet"]}` | {r["i"] + 1} | {role(r["sheet"], r["i"])}{"" if r["used"] else "（使っていない）"} | {pc(r["dr"])}{star(r["dr"])} | {pc(r["lr"])}{star(r["lr"])} | '
                 + (f'{r["tou"]:.2f}' if r['tou'] else '―') + f' | {pc(r["hr"])} | {r["lift"]:.0f} |')
    set_tou = (char.get('settei') or {}).get('tou')
    L += ['', '## 頭身と、体の各部のつり合い', '',
          '- 頭の長さで割ってから、立ち姿と比べた値。倍率を変えても変わらないので、ここが外れた絵は、描き直さないと直らない',
          f'- 立ち姿：頭身 {b0["tou"] or 0:.2f}' + (f'、設定画：頭身 {set_tou}（立ち姿は、設定画の {b0["tou"] / set_tou:.0%}）' if set_tou and b0['tou'] else '、設定画：未記入'),
          f'- めやす：シートの中央の頭身が、立ち姿の ±{TOU_TOL:.0%}。各部は、曲げ・奥行きで短く見えるので、合否に使わず、比べ絵（--parts）と合わせて見る', '',
          '| シート | 頭身 | 立ち姿との比 | 胴 | 脚 | 腕 | すね |', '| --- | --- | --- | --- | --- | --- | --- |']
    for s in dict.fromkeys(r['sheet'] for r in rows):
        rs = [r for r in rows if r['sheet'] == s and r['used']]
        med = lambda key: (lambda v: float(np.median(v)) if v else None)([r[key] for r in rs if r[key]])
        q = med('touR')
        tou = f'{med("tou"):.2f}' if q else '―'
        star2 = '★' if q and abs(q - 1) > TOU_TOL else ''
        L.append(f'| `{s}` | {tou} | {pc(q)}{star2} | ' + ' | '.join(pc(med(x)) for x in ('torsoR', 'legR', 'armR', 'shinR')) + ' |')
    return '\n'.join(L) + '\n'


def compare(char, sheets, rows, zoom, title, plain=False):
    f, fs = font(17), font(22)
    std = char['standH'] * zoom
    by = {}
    for r in rows:
        by.setdefault(r['sheet'], []).append(r)
    band = {}
    for s in sheets:
        top = max((s.m['ay'] - s.m['bbox'][r['i']]['y']) * r['k'] * zoom for r in by[s.name])
        band[s.name] = int(max(top, std)) + 12
    gapx, left, foot = 14, 130, 66
    # コマは、絵の幅だけの間隔で並べる（先頭に、いつも立ち姿を置く）
    base = next(s for s in sheets if s.name == 'p-move')
    plan, W = {}, 0
    for s in sheets:
        items = [(base, rows[0], True)] + [(s, r, False) for r in by[s.name]]
        x, pos = left, []
        for sh, r, ref in items:
            b = sh.m['bbox'][r['i']]
            w = max(78, b['w'] * r['k'] * zoom)
            pos.append((sh, r, ref, x + w / 2))
            x += w + gapx
        plan[s.name] = pos
        W = max(W, int(x))
    H = 40 + sum(band[s.name] + foot for s in sheets)
    im = Image.new('RGB', (W, H), (236, 236, 240))
    d = ImageDraw.Draw(im)
    d.text((8, 8), title, fill=(20, 20, 30), font=fs)
    y = 40
    for s in sheets:
        gy = y + band[s.name]
        d.line((left - 10, gy, W, gy), fill=(120, 120, 130), width=1)
        for x in range(left - 10, W, 12):
            d.line((x, gy - std, x + 5, gy - std), fill=(70, 110, 230), width=1)
        d.text((6, gy - 60), s.name, fill=(20, 20, 30), font=f)
        d.text((6, gy - 38), f'倍率 {char["rel"].get(s.name, 1)}', fill=(90, 90, 100), font=f)
        for sh, r, ref, cx in plan[s.name]:
            b, k = sh.m['bbox'][r['i']], r['k'] * zoom
            c = sh.cell(r['i']).crop((b['x'], b['y'], b['x'] + b['w'], b['y'] + b['h']))
            c = c.resize((max(1, round(b['w'] * k)), max(1, round(b['h'] * k))), Image.LANCZOS)
            ox, oy = round(cx - c.width / 2), round(gy - (sh.m['ay'] - b['y']) * k)
            im.paste(c, (ox, oy), c)
            if r['mark'] and not plain:
                q = r['mark'] + (r['body'] or [])
                P = [(ox + (q[a] - b['x']) * k, oy + (q[a + 1] - b['y']) * k) for a in range(0, len(q), 2)]
                if len(P) > 2:
                    d.line(P[1:], fill=(0, 190, 90), width=2)
                tick(d, P[0], P[1], (255, 0, 0), 12, 2)
            out = lambda v, r=r: v and r['used'] and abs(v - 1) > FRAME_TOL
            t1 = '基準（立ち）' if ref else f'{r["i"] + 1} {role(s.name, r["i"])}'
            t1 += '' if r['used'] else '（未使用）'
            d.text((cx - 38, gy + 2), t1, fill=(20, 20, 30), font=font(14))
            if not ref:
                d.text((cx - 38, gy + 20), f'頭{r["dr"]:.0%}' if r['dr'] else '頭―', fill=(210, 0, 0) if out(r['dr']) else (60, 60, 70), font=f)
                d.text((cx - 38, gy + 40), f'体{r["lr"]:.0%}' if r['lr'] else '体―', fill=(210, 0, 0) if out(r['lr']) else (60, 60, 70), font=f)
        y = gy + foot
    return im


def prompt(char, rows):
    """指示文に入れる「体つきの比率」。頭身は設定画、各部は立ち姿の実測を、設定画の頭身に合わせて伸ばした値。"""
    b0 = rows[0]['base']
    if not b0['tou']:
        sys.exit('立ち姿（p-move の1・2コマ目と p-idle）に、頭と体の印を付けてから使う')
    tou = (char.get('settei') or {}).get('tou') or b0['tou']
    st = [r for r in rows if (r['sheet'] == 'p-move' and r['i'] < 2) or r['sheet'] == 'p-idle']
    q = (tou - 1) / (b0['tou'] - 1)
    m = lambda key: (lambda v: f'{np.median(v) * q:.1f}' if v else None)([r[key] for r in st if r[key]])
    L = ['# 体つきの比率（いちばん大事）',
         f'- **頭（頭のてっぺんからあごの先まで）は、まっすぐ立ったときの身長の {tou:.1f}分の1**。頭を大きく描かない。',
         '- 頭の長さを1としたときの、体の各部の長さ：',
         f'  - あごの先から、また（〔見えないキャラは、上着の先など、印を付けた目印に書き替える〕）まで {m("torso")}',
         f'  - そこから、ひざまで {m("thigh")}', f'  - ひざから、かかとまで {m("shin")}']
    if m('arm'):
        L.append(f'  - 肩から、手首まで {m("arm")}')
    L += ['- しゃがむ・前へ倒れる・脚を開くなどで姿勢が低くなっても、この長さは変わらない（関節が曲がるだけ）。姿勢が低いコマほど頭を大きく、脚を短く描きやすいので、気をつける。',
          '- 全コマで、頭の大きさは同じ。どのコマも、立ち上がれば、立ち姿の参照画像と同じ背丈になる。']
    return '\n'.join(L)


def parts_sheet(char, sheets, rows, head_px=70):
    """頭の大きさをそろえて並べる。青い点線は、立ち姿の足もと。立てるはずの姿なのに足が線に届かないコマは、頭が大きすぎる。"""
    f = font(14)
    by = {(r['sheet'], r['i']): r for r in rows}
    ref = next((r for r in rows if r['sheet'] == 'p-idle' and r['mark']), rows[0])
    sh = {s.name: s for s in sheets}
    band, tiles = [], []
    for s in sheets:
        fs = [by[(s.name, i)] for i in range(s.m['n']) if by[(s.name, i)]['mark'] and by[(s.name, i)]['used']]
        if fs:
            band.append((s.name, [ref] + fs))
    for name, fs in band:
        row = []
        for r in fs:
            s, h = sh[r['sheet']], r['mark']
            z = head_px / math.dist(h[:2], h[2:])
            b = s.m['bbox'][r['i']]
            c = s.cell(r['i']).crop((b['x'], b['y'], b['x'] + b['w'], b['y'] + b['h']))
            c = c.resize((max(1, round(b['w'] * z)), max(1, round(b['h'] * z))), Image.LANCZOS)
            row.append((c, (h[1] - b['y']) * z, r))   # 頭のてっぺんを、同じ高さに置く
        tiles.append((name, row))
    b, h = sh[ref['sheet']].m['bbox'][ref['i']], ref['mark']
    foot = (b['y'] + b['h'] - h[1]) * head_px / math.dist(h[:2], h[2:])
    W = max(sum(max(96, c.width) + 14 for c, _, _ in row) for _, row in tiles) + 20
    hs = [(max(u for _, u, _ in row), max([foot] + [c.height - u for c, u, _ in row])) for _, row in tiles]
    im = Image.new('RGB', (int(W), int(44 + sum(a + d + 76 for a, d in hs))), (236, 236, 240))
    d = ImageDraw.Draw(im)
    d.text((8, 8), f'{char["name"]}（{char["id"]}）  頭の大きさをそろえた比べ絵。青い点線＝立ち姿の足もと', fill=(20, 20, 30), font=font(20))
    y = 44
    for (name, row), (up, dn) in zip(tiles, hs):
        d.text((8, y), name, fill=(20, 20, 30), font=font(17))
        top = y + 24 + up
        for x in range(0, im.width, 12):
            d.line((x, top + foot, x + 5, top + foot), fill=(70, 110, 230), width=2)
        x = 10
        for j, (c, u, r) in enumerate(row):
            w = max(96, c.width)
            im.paste(c, (int(x + (w - c.width) / 2), int(top - u)), c)
            t = '立ち姿' if j == 0 else f'{r["i"] + 1} {role(name, r["i"])}'
            q = f'{r["tou"]:.1f}頭身' if r['tou'] else ' '.join(f'{n}{r[k]:.0%}' for n, k in (('腕', 'armR'), ('すね', 'shinR')) if r[k])
            low = r['touR'] and abs(r['touR'] - 1) > FRAME_TOL
            d.text((x, top + dn + 6), t, fill=(20, 20, 30), font=f)
            d.text((x, top + dn + 24), q, fill=(210, 0, 0) if low else (60, 60, 70), font=f)
            x += w + 14
        y = int(top + dn + 52)
    return im


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description='動きの絵の、頭の大きさ・頭身のそろいを測る')
    ap.add_argument('char')
    ap.add_argument('--mark', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--parts', action='store_true', help='頭の大きさをそろえた比べ絵も出す（体のつり合い）')
    ap.add_argument('--prompt', action='store_true', help='生成の指示文に入れる「体つきの比率」を書き出す')
    ap.add_argument('--tou', type=float, help='--prompt で使う頭身（省くと設定画の値）')
    ap.add_argument('--plain', action='store_true', help='比べ絵に、頭の印を描かない')
    ap.add_argument('--zoom', type=float, default=1.2, help='比べ絵の倍率（1で、論理座標の大きさ）')
    ap.add_argument('--sheets', help='このシートだけ（コンマ区切り。p-move は基準なので、いつも入る）')
    ap.add_argument('--dir', help='絵のフォルダ（省くと assets/sprites/<キャラ>。差し替えの候補を測るとき）')
    ap.add_argument('--heads', default=str(HEADS), help='頭の印のファイル')
    ap.add_argument('--rel', default='', help='倍率を仮に替える（例 p-run=0.9,p-attack=0.95）')
    ap.add_argument('--frame', default='', help='コマごとの補正を仮に替える（例 p-move:5=0.87,p-move:8=0.87。コマは1から数える）')
    ap.add_argument('--no-frame', action='store_true', help='コマごとの補正（frameRel）を掛けずに測る')
    ap.add_argument('--tag', default='')
    ap.add_argument('--out', default=str(OUT))
    a = ap.parse_args()
    chars = load_chars()
    if a.char not in chars:
        sys.exit(f'キャラが無い: {a.char}（{" ".join(chars)}）')
    c = chars[a.char]
    for kv in filter(None, a.rel.split(',')):
        k, v = kv.split('=')
        c['rel'][k] = float(v)
    if a.no_frame:
        c['frameRel'] = {}
    for x in filter(None, a.frame.split(',')):
        k, v = x.split('=')
        s, i = k.split(':')
        c['frameRel'] = {**c['frameRel'], s: {**(c['frameRel'].get(s) or {}), str(int(i) - 1): float(v)}}
    names = c['sheets']
    if a.sheets:
        want = a.sheets.split(',')
        names = [n for n in names if n == 'p-move' or n in want]
    sheets = [s for s in (Sheet(c, n, a.dir) for n in names) if s.ok]
    p = Path(a.heads)
    marks = (json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}).get(a.char, {})
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.mark:
        mark_sheets(c, sheets, out, marks)
        return
    c['settei'] = marks.get('_settei')
    rows = measure(c, sheets, marks)
    if a.prompt:
        b0, st = rows[0]['base'], c['settei'] or {}
        if a.tou:
            c['settei'] = {**st, 'tou': a.tou}
        elif b0['tou'] and st.get('tou') and abs(b0['tou'] / st['tou'] - 1) > SHEET_TOL['lr']:
            print(f'注意: 立ち姿は {b0["tou"]:.1f} 頭身で、設定画の {st["tou"]} とずれている。先に、立ち姿から描き直すか、いまの立ち姿に合わせる（--tou {b0["tou"]:.1f}）かを決める', file=sys.stderr)
        print(prompt(c, rows))
        return
    bad = verdict(rows)
    tag = f'-{re.sub(r"[^0-9A-Za-z_-]", "", a.tag)}' if a.tag else ''
    (out / f'{a.char}{tag}.md').write_text(table(c, rows), encoding='utf-8')
    im = compare(c, sheets, rows, a.zoom, f'{c["name"]}（{a.char}）{a.tag}  画面の大きさの{a.zoom}倍', a.plain)
    im.save(out / f'{a.char}{tag}.png')
    if a.parts:
        parts_sheet(c, sheets, rows).save(out / f'{a.char}{tag}-parts.png')
    print(table(c, rows))
    print(out / f'{a.char}{tag}.png', im.size)
    for s, i, what, v in bad:
        print(f'めやすの外: {s}' + ('（シートの中央）' if i is None else f' の{i + 1}コマ目 {role(s, i)}') + f' {what} {v:.0%}')
    if a.check:
        none = [f'{r["sheet"]}:{r["i"] + 1}' for r in rows if r['used'] and not r['mark']]
        if none:
            print('頭の印が無いコマ:', ' '.join(none))
        sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
