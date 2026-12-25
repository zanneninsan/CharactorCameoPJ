# 坂と高低差を付ける前と後の全体図を、話ごとに上下に並べて1枚の絵にする。ブラウザは要らない。
# 使い方（apps/zannenin-action で）：python tools/stage-compare.py <出力フォルダ> [話のid,…] [1マスの大きさ]
# 地面は舞台の色、坂は金の線。丸：赤＝敵、紫＝ボス、金＝金貨、緑＝回復など、白い旗＝中間の鐘、札＝立て札。うすい輪＝金の印。
import json, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ids = sys.argv[2] if len(sys.argv) > 2 else ''
P = int(sys.argv[3]) if len(sys.argv) > 3 else 14
here = Path(__file__).resolve().parent
data = json.loads(subprocess.run(['node', str(here / 'stage-compare.mjs'), ids], capture_output=True, check=True).stdout.decode('utf-8'))
font = lambda n: ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', n)
GROUND = {'shimokita': '#8a5a44', 'neosaitama': '#3f5f8f', 'cathedral': '#6d5a8e', 'harbor': '#4d7f8a', 'aquarium': '#2f7a86', 'waterway': '#5b7a55'}
SLOPE = {'J': (0, 1), 'L': (1, 0), '1': (0, .5), '2': (.5, 1), '3': (1, .5), '4': (.5, 0)}

def draw(lv, theme, pad):
    im = Image.new('RGB', (lv['w'] * P, (lv['h'] + pad) * P), '#1d1829'); d = ImageDraw.Draw(im)
    for x in range(0, lv['w'], 10): d.line([(x * P, 0), (x * P, im.height)], fill='#2a243a')
    g = GROUND.get(theme, '#666')
    for y, row in enumerate(lv['tiles']):
        for x, c in enumerate(row):
            a = (x * P, y * P, (x + 1) * P - 1, (y + 1) * P - 1)
            if c == '#': d.rectangle((a[0], a[1], a[2] + 1, a[3] + 1), fill=g)
            elif c == '~': d.rectangle((a[0], a[1], a[2] + 1, a[3] + 1), fill='#3fbf9a')
            elif c in SLOPE:
                l, r = SLOPE[c]; slick = lv['tiles'][y + 1][x] == '~'
                p = [(x * P, (y + 1 - l) * P), ((x + 1) * P, (y + 1 - r) * P)]
                d.polygon(p + [((x + 1) * P, (y + 1) * P), (x * P, (y + 1) * P)], fill='#3fbf9a' if slick else g)
                d.line(p, fill='#ffd84a', width=max(2, P // 5))
            elif c == '=': d.rectangle((a[0], a[1], a[2] + 1, a[1] + P // 3), fill='#c9b28a')
            elif c == 'C': d.rectangle((a[0] + 1, a[1], a[2], a[1] + P // 2), fill='#b98a6a')
            elif c == '^': d.polygon([(a[0], a[3] + 1), (a[0] + P / 2, a[1] + P // 3), (a[2] + 1, a[3] + 1)], fill='#e8e8f0')
            elif c == 'B': d.rectangle(a, fill='#a07038', outline='#5a3c18')
            elif c == 'G': d.rectangle((a[0] + P // 4, a[1], a[2] - P // 4, a[3] + 1), fill='#9aa0b0')
    for y, row in enumerate(lv['tiles']): # 地面のへり
        for x, c in enumerate(row):
            if c in '#~' and y and lv['tiles'][y - 1][x] in '.^': d.line([(x * P, y * P), ((x + 1) * P, y * P)], fill='#f0dcc0' if c == '#' else '#c8fff0', width=max(1, P // 7))
    for e in lv['ents']:
        x, y = (e['x'] + .5) * P, (e['y'] + .5) * P; t = e['t']
        def dot(r, f): d.ellipse((x - r, y - r, x + r, y + r), fill=f, outline='#1d1829')
        if t == 'coin': dot(P * .22, '#ffd84a')
        elif t in ('start', 'goal'): d.text((x, y - P * .8), 'START' if t == 'start' else 'GOAL', font=font(int(P * 1.1)), fill='#8dff9a' if t == 'start' else '#ff9a5a', anchor='mm')
        elif t == 'checkpoint': d.line([(x, y + P / 2), (x, y - P)], fill='#fff', width=2); d.polygon([(x, y - P), (x + P * .8, y - P * .6), (x, y - P * .2)], fill='#fff')
        elif t == 'sign': d.rectangle((x - P * .45, y - P * .4, x + P * .45, y + P * .15), fill='#f0dcc0'); d.line([(x, y + P * .15), (x, y + P / 2)], fill='#f0dcc0', width=2)
        elif t in ('lift', 'liftv'):
            q = e['dist']; dx, dy = (q, 0) if t == 'lift' else (0, -q); d.line([((e['x'] + 1.5) * P, y), ((e['x'] + 1.5 + dx) * P, y + dy * P)], fill='#7ad0ff', width=1); d.rectangle((e['x'] * P, e['y'] * P, (e['x'] + 3) * P, (e['y'] + .4) * P), fill='#7ad0ff')
        elif e['g'] == 'boss' or t.startswith('boss'): r = P * 1.3; d.ellipse((x - r, y - 2 * r + P / 2, x + r, y + P / 2), fill='#b06aff', outline='#fff')
        elif e['g'] == 'enemy': dot(P * (.75 if t.startswith('big') else .42), '#ff5a6a')
        elif t == 'spring': d.rectangle((x - P * .4, y, x + P * .4, y + P / 2), fill='#ff9ad0')
        else: dot(P * .32, '#7dff9d')
    for x, y in lv['seals']: r = P * .5; d.ellipse((x * P - r, y * P - r, x * P + r, y * P + r), outline='#ffe9a0', width=2)
    return im

cards = []
for s in data:
    b, a = draw(s['before'], s['theme'], 0), draw(s['after'], s['theme'], 0)
    W = max(b.width, a.width) + 20; H = 40 + b.height + 26 + a.height + 16
    c = Image.new('RGB', (W, H), '#120e1a'); d = ImageDraw.Draw(c)
    d.text((10, 8), f"{s['name']}（{s['themeName']}）", font=font(20), fill='#fff')
    def cap(y, k, lv): d.text((10, y), f"{k}　幅{lv['w']}・高さ{lv['h']}・坂 {sum(ch in 'JL24' for r in lv['tiles'] for ch in r)} か所", font=font(13), fill='#ffd84a' if k == '後' else '#bbb')
    d.text((W - 10, 14), f"上：前（幅{s['before']['w']}）　下：後", font=font(13), fill='#bbb', anchor='ra'); c.paste(b, (10, 40)); cap(42 + b.height, '後', s['after']); c.paste(a, (10, 40 + b.height + 22))
    c.save(out / f"{s['id']}.png"); cards.append(c)
if len(cards) > 1:
    W = max(c.width for c in cards); H = sum(c.height + 8 for c in cards); sheet = Image.new('RGB', (W, H), '#120e1a'); y = 0
    for c in cards: sheet.paste(c, (0, y)); y += c.height + 8
    sheet.save(out / ('all.png' if not ids else 'sample.png'))
print(f'{len(cards)} 話 → {out}')
