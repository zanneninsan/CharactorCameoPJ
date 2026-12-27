#!/usr/bin/env python3
"""キャラの動きの絵の検査を、1回でまとめて走らせる（絵には手を入れない。読むだけ）。

使い方（apps/zannenin-action で）:
  python tools/check-character-art.py hanabi             1体
  python tools/check-character-art.py --all              選べる自機みんな
  python tools/check-character-art.py --all --md 表.md   結果を markdown の表にも書く

見るもの
  コマ      絵の大きさと、切り出しの .json（cw・ch・cols・n・ax・ay・bbox）が合うか。要る絵（共通の6枚と、キャラ定義の
            sheets）が全部あるか。共通の6枚のコマの数が足りるか
  粒・ムラ  平らな色面のばらつき（階調）。tools/art-cleanup の測り方
  ふち      緑抜きの残りの、緑のにじみ
  まつ毛    tools/check-lash.py（まつ毛が髪と同じ白の、残念院さん・魔法少女だけ）
  頭身      tools/check-proportion.py --check（頭の印を付けたキャラだけ）
  WebP      src/webp-sheets.js にある絵の写しが、いまの PNG から作った物か

結果は3つ：ok／見る（目で確かめる。終了コードには入れない）／NG（終了コード1）。
粒・ムラ・ふちのめやすは仮で、「見る」しか出さない（絵柄の描き込みでも大きくなるため）。数字は、絵を見る代わりにはならない。
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT.parent.parent / 'tools' / 'art-cleanup'))
from artcleanup import files, metrics  # noqa: E402

# めやす（仮。2026-12-26 の8体の値から置いた。README「キャラの絵を仕上げる・まとめて検査する」）
GRAIN, MOTTLE = 0.35, 0.75     # シートの中央の値が、これより大きければ「仕上げ前」
FRINGE = 1.0                   # 透けたふちのうち、緑がにじんだ画素の割合（%）
MUST = ['p-move', 'p-run', 'p-attack', 'p-attack2', 'p-attack3', 'p-special']
COUNT = {n: 6 if n == 'p-run' else 8 for n in MUST}     # 動きが使うコマの数。足りないと、最後のコマで代わりに出る
WHITE_LASH = {'zannenin', 'mahou'}
HEADS = ROOT / 'tools' / 'proportion-heads.json'

JS = "import { CHARACTERS } from './src/characters.js'; console.log(JSON.stringify(CHARACTERS.map((c) => [c.id, c.key, c.name, c.sheets || []])));"


def characters():
    r = subprocess.run(['node', '--input-type=module', '-e', JS], cwd=ROOT, capture_output=True, encoding='utf-8')
    if r.returncode:
        sys.exit(f'キャラの一覧を読めない\n{r.stderr}')
    return {c[0]: {'key': c[1], 'name': c[2], 'sheets': c[3]} for c in json.loads(r.stdout)}


def missing(c, names):
    """無いとゲームで選べない絵のうち、無い物。共通の6枚と、キャラ定義の sheets（optSheets は無くても遊べるので見ない）。"""
    return [n for n in dict.fromkeys(MUST + c['sheets']) if n not in names]


def tool(name, *args):
    r = subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'tools' / name), *args], cwd=ROOT, capture_output=True, encoding='utf-8')
    return r.returncode, r.stdout, r.stderr


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and np.isfinite(v)


def frame_faults(name, meta, shape):
    """切り出しの .json の欠け・食い違い。cw・ch・cols・n は files.cells_of が見る。ここで見るのは、ほかにゲームが読む物：
    ax・ay（足元。drawFrame）と、全部のコマの bbox（体の枠。ホーム・一枚絵の大きさ・当たり）。"""
    cw, ch, cols, n = meta['cw'], meta['ch'], meta['cols'], meta['n']
    bad = []
    if (shape[1], shape[0]) != (cw * cols, ch * -(-n // cols)):
        bad.append(f'{name}：絵の大きさが、コマの並び（{cols}列・{n}コマ）と合わない')
    if n < COUNT.get(name, 1):
        bad.append(f'{name}：コマが足りない（{n}／{COUNT[name]}）')
    if not (num(meta.get('ax')) and num(meta.get('ay'))):
        bad.append(f'{name}：足元の位置（ax・ay）が無い')
    box = meta.get('bbox')
    if not isinstance(box, list) or len(box) != n:
        return bad + [f'{name}：体の枠（bbox）が、コマの数だけ無い（{len(box) if isinstance(box, list) else 0}／{n}）']
    for i, b in enumerate(box):
        if not isinstance(b, dict) or not all(num(b.get(k)) for k in 'xywh') or b['w'] <= 0 or b['h'] <= 0:
            bad.append(f'{name}：{i + 1}コマ目の体の枠が無いか、数字がおかしい')
        elif b['x'] < 0 or b['y'] < 0 or b['x'] + b['w'] > cw or b['y'] + b['h'] > ch:
            bad.append(f'{name}：{i + 1}コマ目の体の枠が、コマからはみ出す')
    return bad


def look(f):
    """1枚ぶんの数字と、コマの食い違い。"""
    bad = []
    try:
        im, extra = files.load(f)
    except (OSError, ValueError, files.Refused) as e:
        return {'name': f.stem, 'bad': [f'{f.stem}：絵を読めない（{e}）'], 'grain': None, 'mottle': None, 'fringe': None, 'clean': None}
    try:
        meta = json.loads(f.with_suffix('.json').read_text('utf-8'))
        cells = files.cells_of(meta, im.shape)
        bad += frame_faults(f.stem, meta, im.shape)
        if im.shape[2] == 4:
            bad += [f'{f.stem}：{i + 1}コマ目が空' for i, (x, y, w, h) in enumerate(cells) if not im[y:y + h, x:x + w, 3].any()]
    except (OSError, ValueError, KeyError, TypeError, files.Refused) as e:
        bad.append(f'{f.stem}：コマの .json が無いか、絵と合わない（{e if isinstance(e, files.Refused) else type(e).__name__}）')
    if im.shape[2] != 4:
        bad.append(f'{f.stem}：透明（アルファ）が無い')
    n = metrics.flat_noise(im)
    return {'name': f.stem, 'bad': bad, 'grain': n['grain'], 'mottle': n['mottle'], 'fringe': metrics.edge_fringe(im), 'clean': extra['mark']}


def check_char(cid, c, heads, webp, pool):
    d = ROOT / 'assets' / 'sprites' / (c['key'] or '')
    sheets = sorted(d.glob('p-*.png'))
    res = {}
    if not sheets:
        return {'コマ': ('NG', '動きの絵が無い')}
    lash = pool.submit(tool, 'check-lash.py', *map(str, sheets)) if cid in WHITE_LASH else None
    prop = pool.submit(tool, 'check-proportion.py', cid, '--check', '--tag', 'check') if heads.get(cid) else None
    rows = list(pool.map(look, sheets))
    bad = [f'{n}：無い' for n in missing(c, {f.stem for f in sheets})] + [b for r in rows for b in r['bad']]
    res['コマ'] = ('NG', '、'.join(bad)) if bad else ('ok', f'{len(sheets)}枚')
    try:
        rules = [r for r in files.rules_for(sheets[0]) if r[1] in ('never', 'ask')]
    except files.Refused as e:
        rules, res['仕上げの表'] = [], ('NG', str(e))
    done = sum(1 for r in rows if r['clean'])
    for key, jp, lim in (('grain', '粒', GRAIN), ('mottle', 'ムラ', MOTTLE)):
        v = [r[key] for r in rows if r[key] is not None]
        if not v:
            res[jp] = ('見る', '平らな色面が足りず、測れない')
            continue
        mid = float(np.median(v))
        say = f'{mid:.2f}（{min(v):.2f}〜{max(v):.2f}）'
        if rules:
            res[jp] = ('ok', f'{say} 仕上げの対象外')
        elif mid > lim:
            res[jp] = ('見る', f'{say} ' + ('仕上げ前' if not done else f'仕上げ済み {done}/{len(rows)}枚'))
        else:
            res[jp] = ('ok', say)
    fr = [(r['fringe']['green_pct'], r['name']) for r in rows if r['fringe']]
    top = max(fr) if fr else (0, '')
    res['ふち'] = ('見る', f'緑のにじみ 最大 {top[0]}%（{top[1]}）') if top[0] > FRINGE else ('ok', f'最大 {top[0]}%')
    if lash:
        code, out, err = lash.result()
        v = [(float(m[2]), m[1]) for m in re.finditer(r'([\w-]+)\.png: 中央値 ([\d.]+)', out)]
        res['まつ毛'] = ('NG' if code else 'ok', f'最大 {max(v)[0]}（{max(v)[1]}。線16）' if v else (err or out).strip()[-200:])
    else:
        res['まつ毛'] = ('―', '白いまつ毛でない')
    if prop:
        code, out, err = prop.result()
        miss = [ln for ln in out.splitlines() if ln.startswith(('めやすの外', '頭の印が無い'))]
        old = [ln for ln in err.splitlines() if ln.startswith('注意')]
        if code and not miss:
            res['頭身'] = ('NG', f'測れなかった：{(err or out).strip()[-200:]}')
        elif old:
            res['頭身'] = ('NG', f'頭の印が、いまの絵のものでない（{len(old)}枚）')
        else:
            res['頭身'] = ('NG', f'めやすの外 {len(miss)}件') if code else (('見る', miss[0]) if miss else ('ok', 'めやすの中'))
    else:
        res['頭身'] = ('見る', '頭の印が無く、測っていない')
    want = {n: v for n, v in webp.get(c['key'] or '', {}).items() if n.startswith('p-')}  # 接頭辞なしの所には、敵・足場の絵も並ぶ
    stale = [n for n, (_, s) in want.items() if not (d / f'{n}.png').exists() or not (d / f'{n}.webp').exists()
             or hashlib.sha1((d / f'{n}.png').read_bytes()).hexdigest()[:10] != s]
    left = sorted({f.stem for f in d.glob('p-*.webp')} - set(want))
    if stale:
        res['WebP'] = ('NG', f'写しが古いか無い：{"、".join(stale)}（tools/make-webp.py {cid}）')
    elif left:
        res['WebP'] = ('見る', f'一覧に無い写しがある：{"、".join(left)}')
    else:
        res['WebP'] = ('ok', f'{len(want)}枚') if want else ('―', 'PNG で配る')
    return res


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('chars', nargs='*')
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--md', type=Path)
    a = ap.parse_args()
    known = characters()
    ids = list(known) if a.all else a.chars
    if not ids:
        ap.error('キャラの名前か --all')
    lost = [i for i in ids if i not in known]
    if lost:
        sys.exit(f'キャラが無い：{"、".join(lost)}（{" ".join(known)}）')
    heads = json.loads(HEADS.read_text('utf-8')) if HEADS.exists() else {}
    text = (ROOT / 'src' / 'webp-sheets.js').read_text('utf-8')
    webp = json.loads(re.search(r'WEBP_SHEETS = (\{.*\});', text, re.S).group(1))
    ng, table = 0, []
    with ThreadPoolExecutor(6) as pool:
        for cid in ids:
            res = check_char(cid, known[cid], heads, webp, pool)
            print(f'\n■ {known[cid]["name"]}（{cid}）')
            for k, (state, say) in res.items():
                print(f'  {state:<3}\t{k}\t{say}', flush=True)
                ng += state == 'NG'
            table.append((cid, res))
    if a.md:
        keys = list(dict.fromkeys(k for _, r in table for k in r))
        L = ['| キャラ | ' + ' | '.join(keys) + ' |', '| --- |' + ' --- |' * len(keys)]
        for cid, r in table:
            L.append(f'| `{cid}` | ' + ' | '.join(f'{r[k][0]}：{r[k][1]}' if k in r and r[k][0] != '―' else '―' for k in keys) + ' |')
        a.md.write_text('\n'.join(L) + '\n', 'utf-8', newline='\n')
    print(f'\n{len(ids)}体。NG {ng}件。' + ('' if ng else '「見る」の所は、絵を拡大して目で確かめる。'))
    sys.exit(1 if ng else 0)


if __name__ == '__main__':
    main()
