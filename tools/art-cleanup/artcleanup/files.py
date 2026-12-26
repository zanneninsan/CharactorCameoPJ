"""絵の読み書き、動きのシートのコマの位置、処理の記録、比べ絵、数字の表。"""
import hashlib
import json
import re
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

from . import core, metrics

KINDS = ('.png', '.jpg', '.jpeg', '.webp', '.bmp')
MARK = 'art-cleanup'      # 仕上げ済みの PNG に書く印（重ねがけを止めるため）
CONFIG = 'art-cleanup.config.json'      # 触ってよい絵かどうかの表。絵の上のフォルダのどこかに置く
RULES = ('never', 'ask', 'warn')
LIGHT, DARK = (238, 240, 246), (24, 20, 34)
MODE_JP = {'smooth': '色面だけ', 'line': '色面＋主線'}
STRENGTH_JP = {'weak': '弱', 'mid': '中', 'strong': '強'}


class Refused(Exception):
    """処理してはいけない・できない絵。理由を文で持つ。"""


def rules_for(path):
    """絵の上のフォルダにある art-cleanup.config.json から、この絵に当てはまる決まり [(名前, rule, 理由), …]。"""
    p, found = Path(path).resolve(), {}
    for d in p.parents:
        f = d / CONFIG
        if not f.is_file():
            continue
        names = json.loads(f.read_text('utf-8')).get('names', {})
        words = set(re.split(r'[-_.\s/]+', p.relative_to(d).as_posix().lower()))
        for k, v in names.items():
            if v.get('rule') not in RULES:
                raise Refused(f'{CONFIG} の {k} の rule が、{"・".join(RULES)} のどれでもない')
            if k.lower() in words:
                found.setdefault(k, (v['rule'], v.get('reason', '')))
    return [(k, *v) for k, v in found.items()]


def guard(path, include=(), replacing=False):
    """触ってはいけない絵なら Refused。戻り値は、知らせるだけの理由の並び。replacing＝元の絵の差し替え。"""
    notes = []
    for name, rule, why in rules_for(path):
        if rule == 'never':
            raise Refused(f'仕上げの対象外。{why}')
        if name in include:
            continue
        if rule == 'ask' or replacing:
            raise Refused(f'ふだんは仕上げない。{why}（それでもかけるなら --include {name}）')
        notes.append(why)
    return notes


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load(path):
    """8ビットの RGB か RGBA の配列と、PNG の印・ICC プロファイル。"""
    with Image.open(path) as im:
        if getattr(im, 'n_frames', 1) > 1:
            raise Refused('動く画像は扱わない')
        if im.mode in ('I', 'F') or im.mode.startswith('I;'):
            raise Refused('8ビットより深い絵は扱わない（階調を落としてしまうため）')
        if im.mode in ('CMYK', 'YCbCr', 'LAB', 'HSV'):
            raise Refused(f'色の持ち方が {im.mode} の絵は扱わない')
        if im.getexif().get(274, 1) != 1:
            raise Refused('向きの情報（EXIF）が付いている。先に正しい向きで書き出す')
        info = dict(im.info)
        alpha = 'A' in im.mode or 'transparency' in info
        arr = np.asarray(im.convert('RGBA' if alpha else 'RGB')).copy()
    return arr, {'mark': info.get(MARK), 'icc': info.get('icc_profile')}


def cells_of(meta, shape):
    """切り出しの JSON（cw・ch・cols・n）から、コマの四角の並び。絵の大きさと合わなければ止まる。"""
    try:
        cw, ch, cols, n = (int(meta[k]) for k in ('cw', 'ch', 'cols', 'n'))
    except (KeyError, TypeError, ValueError):
        raise Refused('コマの位置の JSON に cw・ch・cols・n が無い') from None
    if min(cw, ch, cols, n) < 1:
        raise Refused('コマの位置の JSON の数字がおかしい')
    cells = [(i % cols * cw, i // cols * ch, cw, ch) for i in range(n)]
    if max(x + w for x, _, w, _ in cells) > shape[1] or max(y + h for _, y, _, h in cells) > shape[0]:
        raise Refused('コマの位置の JSON が、絵の大きさと合わない')
    return cells


def sheet_meta(path):
    """絵のとなりに、同じ名前の切り出しの JSON があれば読む。別の用途の JSON なら無視する。"""
    j = Path(path).with_suffix('.json')
    if not j.exists():
        return None
    try:
        m = json.loads(j.read_text('utf-8'))
    except ValueError:
        return None
    return m if isinstance(m, dict) and {'cw', 'ch', 'cols', 'n'} <= set(m) else None


def params(mode, strength, over=None):
    p = {**core.STRENGTH[strength], **(over or {})}
    return p if mode == 'line' else {k: v for k, v in p.items() if k not in ('crisp', 'ink')}


def process(path, mode, strength, over=None, meta=None, again=False):
    """1枚を処理する。戻り値：もとの配列、処理した配列、コマの並び（無ければ None）、付け足しの情報。"""
    src, extra = load(path)
    if extra['mark'] and not again:
        raise Refused(f'もう仕上げてある（{extra["mark"]}）。重ねがけせず、もとの絵から作り直す')
    cells = cells_of(meta, src.shape) if meta else None
    fn = core.clean_cells if cells else core.clean_rgba
    out = fn(src, cells, mode, strength, **(over or {})) if cells else fn(src, mode, strength, **(over or {}))
    if out.shape != src.shape or (src.shape[2] == 4 and not np.array_equal(out[..., 3], src[..., 3])):
        raise Refused('大きさか切り抜き（アルファ）が変わった。道具の不具合なので、書かない')
    return src, out, cells, extra


def save(path, arr, mode, strength, icc=None):
    info = PngImagePlugin.PngInfo()
    info.add_text(MARK, f'{core.VERSION} {mode} {strength}')
    kw = {'icc_profile': icc} if icc else {}
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr).save(path, 'PNG', pnginfo=info, optimize=True, **kw)


def measure(src, out, cells=None, zones=()):
    m = metrics.flat_mask(src)
    r = {'before': {**metrics.flat_noise(src, m), 'lines': metrics.lines(src)},
         'after': {**metrics.flat_noise(out, m), 'lines': metrics.lines(out)},
         'change': metrics.change(src, out, zones)}
    if cells:
        ratio = []
        for x, y, w, h in cells:
            s = (slice(y, y + h), slice(x, x + w))
            a, b = metrics.flat_noise(src[s], m[s])['grain'], metrics.flat_noise(out[s], m[s])['grain']
            ratio.append(round(b / a, 2) if a else None)
        r['frames'] = ratio
    return r


def record(path, out_path, mode, strength, over, cells, numbers=None, name=None):
    """処理の記録。個人のフォルダの場所は書かない（ファイルの名前だけ）。"""
    return {'tool': MARK, 'version': core.VERSION, 'source': name or Path(path).name, 'source_sha256': sha(path),
            'output': Path(out_path).name, 'output_sha256': sha(out_path), 'mode': mode, 'strength': strength,
            'params': params(mode, strength, over), 'cells': len(cells) if cells else None, 'numbers': numbers}


def _font(n):
    for f in ('YuGothB.ttc', 'meiryob.ttc', 'msgothic.ttc', 'NotoSansCJK-Bold.ttc', 'Hiragino Sans GB.ttc', 'arial.ttf', 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, n)
        except OSError:
            pass
    return ImageFont.load_default()


def over_bg(a, bg):
    if a.shape[2] == 3:
        return a.astype(np.float32)
    k = a[..., 3:].astype(np.float32) / 255
    return a[..., :3] * k + np.array(bg, np.float32) * (1 - k)


def spots(src, out, w, h):
    """比べる所を自動で選ぶ：いちばんムラが取れた平らな面、線の多い所、ふち、いちばん変わった所。"""
    rgb = src[..., :3].astype(np.float32)
    solid = src[..., 3] == 255 if src.shape[2] == 4 else np.ones(src.shape[:2], bool)
    d = np.abs(rgb - out[..., :3]).max(-1)
    flat = metrics.flat_mask(src).astype(np.float32)
    line = (core.line_strength(rgb, solid) > 40).astype(np.float32)
    maps = [('平らな色面', d * flat), ('線の多い所', line)]
    if src.shape[2] == 4:
        a = src[..., 3]
        maps.append(('ふち', ((a > 0) & (a < 255)).astype(np.float32)))
    maps.append(('いちばん変わった所', d))
    H, W = d.shape
    w, h = min(w, W), min(h, H)
    used, res = np.zeros((H, W), bool), []
    for name, m in maps:
        s = cv2.boxFilter(m, -1, (w, h), anchor=(0, 0), normalize=True, borderType=cv2.BORDER_CONSTANT)[:H - h + 1, :W - w + 1].copy()
        s[used[:H - h + 1, :W - w + 1]] = -1
        y, x = np.unravel_index(int(np.argmax(s)), s.shape)
        res.append((name, int(x), int(y), w, h))
        used[max(0, y - h + 1):y + h, max(0, x - w + 1):x + w] = True
    return res


def compare_image(src, out, label, zoom=4, size=(110, 84), places=None):
    """もと・仕上げ後を横に並べた比べ絵。透ける絵は、明るい面と暗い面の両方。平らな色面は、差を8倍に強めた段も付ける。"""
    places = places or spots(src, out, *size)
    bgs = [('明るい面', LIGHT), ('暗い面', DARK)] if src.shape[2] == 4 else [('', LIGHT)]
    f, cols = _font(17), []
    for bn, bg in bgs:
        a, b = over_bg(src, bg), over_bg(out, bg)
        for boost in (0, 1):
            for who, im in (('もと', a), (label, b)):
                cols.append((f'{who} {bn}' + ('（差を8倍）' if boost else ''), im, a, boost))
    pw, ph = max(p[3] for p in places) * zoom, max(p[4] for p in places) * zoom
    sheet = Image.new('RGB', (len(cols) * (pw + 4), len(places) * (ph + 50)), (56, 56, 60))
    d = ImageDraw.Draw(sheet)
    for r, (name, x, y, w, h) in enumerate(places):
        Y = r * (ph + 50)
        d.text((6, Y + 2), f'{name}  x{x} y{y}（{zoom}倍）', fill=(255, 220, 120), font=f)
        for c, (cap, im, ref, boost) in enumerate(cols):
            q = im[y:y + h, x:x + w]
            if boost:
                q = (q - np.median(ref[y:y + h, x:x + w].reshape(-1, 3), 0)) * 8 + 128
            p = Image.fromarray(np.clip(np.rint(q), 0, 255).astype(np.uint8)).resize((w * zoom, h * zoom), Image.NEAREST)
            d.text((c * (pw + 4) + 6, Y + 24), cap, fill=(255, 255, 255), font=f)
            sheet.paste(p, (c * (pw + 4), Y + 46))
    return sheet


def strip_image(src, out, cells, label):
    """動きのシートの、コマを順に並べた帯（もと・仕上げ後・変わった量を20倍にした図）。コマごとの効きのむらを見る。"""
    f = _font(17)
    w, h = cells[0][2], cells[0][3]
    diff = np.clip(np.abs(src[..., :3].astype(np.float32) - out[..., :3]) * 20, 0, 255)
    rows = [('もと', over_bg(src, LIGHT)), (label, over_bg(out, LIGHT)), ('もと 暗い面', over_bg(src, DARK)),
            (f'{label} 暗い面', over_bg(out, DARK)), ('変わった量×20', diff)]
    im = Image.new('RGB', (len(cells) * w, len(rows) * (h + 24)), (56, 56, 60))
    d = ImageDraw.Draw(im)
    for r, (cap, a) in enumerate(rows):
        a = np.clip(np.rint(a), 0, 255).astype(np.uint8)
        d.text((6, r * (h + 24) + 2), cap, fill=(255, 255, 255), font=f)
        for i, (x, y, cw, ch) in enumerate(cells):
            im.paste(Image.fromarray(a[y:y + ch, x:x + cw]), (i * w, r * (h + 24) + 24))
    return im


def _l(v, k):
    return f'{v[k]["contrast"]}／{v[k]["width"]}' if v.get(k) else '―'


def table(rows):
    """rows＝[(名前, measure の戻り値), …] を markdown の表にする。"""
    L = ['| 絵 | 粒 前→後 | ムラ 前→後 | 主線の濃さ／太さ 前→後 | 薄い線 前→後 | 薄い線の残り | 変化の平均・最大（階調） | 色の平均のずれ RGB | アルファの変化 | コマごとの粒の残り |',
         '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |']
    for name, n in rows:
        a, b, c = n['before'], n['after'], n['change']
        fr = [v for v in n.get('frames') or [] if v is not None]
        L.append(f'| {name} | {a["grain"]} → {b["grain"]} | {a["mottle"]} → {b["mottle"]} | {_l(a["lines"], "dark")} → {_l(b["lines"], "dark")} | '
                 f'{_l(a["lines"], "faint")} → {_l(b["lines"], "faint")} | {"―" if c["thin_kept_pct"] is None else str(c["thin_kept_pct"]) + "%"} | {c["mean"]}・{c["max"]} | {"・".join(f"{v:+.2f}" for v in c["shift"])} | '
                 f'{c["alpha_px"]} 画素 | ' + (f'{min(fr):.2f}〜{max(fr):.2f}' if fr else '―') + ' |')
    return '\n'.join(L)
