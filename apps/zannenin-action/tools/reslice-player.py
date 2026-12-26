#!/usr/bin/env python3
"""残念院さん（通常版・魔法少女）の動きのシートを、決まった指定で切り出し直す。

シートごとの原本と切り出しの指定は tools/player-sheets.json にある
（指定を1つでも変えると、コマの大きさ・足元の位置が変わって、当たりや絵の位置がずれる）。

    python tools/reslice-player.py --out <フォルダ>       仮の場所へ切り出す（<フォルダ>/z と <フォルダ>/mahou）
    python tools/reslice-player.py --apply                assets/sprites へ切り出す（上書き）
    python tools/reslice-player.py --apply p-move mahou/p-wand   名前を指定して一部だけ
    python tools/reslice-player.py --diff <フォルダ>      仮の場所の JSON を、いまの assets と比べる

原本（imagegen/…）はリポジトリに入れていないので、絵を作ったPCでだけ動く。
シートの一部のコマだけを、別の原本の絵に入れ替えるときは、指定に swap を書く：
    "swap": { "src": 原本, "cols": 列, "rows": 段, "flags": [...], "to": [入れる先のコマ番号（0始まり）, …] }
足元の位置をそろえて入れ、はみ出す分だけコマを広げる。大きさは flags の --scale で合わせる。

切り出したあとは python tools/check-lash.py で、まつ毛が黒くなっていないかを測る。
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def target(key, out):
    sub, name = ('mahou', key.split('/', 1)[1]) if key.startswith('mahou/') else ('', key)
    if out is None:
        return name, os.path.join(ROOT, 'assets', 'sprites', sub) if sub else os.path.join(ROOT, 'assets', 'sprites')
    return name, os.path.join(out, sub or 'z')


def read_sheet(folder, name):
    m = json.load(open(os.path.join(folder, name + '.json'), encoding='utf-8'))
    im = Image.open(os.path.join(folder, name + '.png')).convert('RGBA')
    return m, [im.crop((i % m['cols'] * m['cw'], i // m['cols'] * m['ch'], (i % m['cols'] + 1) * m['cw'], (i // m['cols'] + 1) * m['ch'])) for i in range(m['n'])]


def swap_frames(folder, name, part, to):
    """folder/name のシートの to 番目のコマを、part のシートのコマに入れ替える。足元（ax, ay）をそろえ、必要な分だけコマを広げる。"""
    m, cells = read_sheet(folder, name)
    pm, pcells = read_sheet(*part)
    if len(to) != pm['n']:
        sys.exit(f'{name}: 入れ替えるコマの数が合わない（{len(to)} と {pm["n"]}）')
    use = [(cells[i], m, m['bbox'][i]) for i in range(m['n'])]
    for j, i in enumerate(to):
        use[i] = (pcells[j], pm, pm['bbox'][j])
    ax, ay = max(k['ax'] for _, k, _ in use), max(k['ay'] for _, k, _ in use)
    cw = ax + max(k['cw'] - k['ax'] for _, k, _ in use)
    ch = ay + max(k['ch'] - k['ay'] for _, k, _ in use)
    cols, n = m['cols'], m['n']
    sheet = Image.new('RGBA', (cw * cols, ch * -(-n // cols)), (0, 0, 0, 0))
    boxes = []
    for i, (cell, k, b) in enumerate(use):
        dx, dy = ax - k['ax'], ay - k['ay']
        sheet.paste(cell, (i % cols * cw + dx, i // cols * ch + dy))
        boxes.append({'x': b['x'] + dx, 'y': b['y'] + dy, 'w': b['w'], 'h': b['h']})
    sheet.save(os.path.join(folder, name + '.png'), optimize=True)
    with open(os.path.join(folder, name + '.json'), 'w', encoding='utf-8') as fp:
        json.dump({'cw': cw, 'ch': ch, 'cols': cols, 'n': n, 'ax': ax, 'ay': ay, 'bbox': boxes}, fp, ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--out')
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--diff')
    args = ap.parse_args()
    sheets = json.load(open(os.path.join(HERE, 'player-sheets.json'), encoding='utf-8'))['sheets']
    keys = args.names or list(sheets)
    for k in keys:
        if k not in sheets:
            sys.exit(f'知らない名前：{k}（player-sheets.json にあるのは {" ".join(sheets)}）')
    if args.diff:
        worst = 0
        for k in keys:
            name, cur_dir = target(k, None)
            _, new_dir = target(k, args.diff)
            cur_f, new_f = os.path.join(cur_dir, name + '.json'), os.path.join(new_dir, name + '.json')
            for f in (cur_f, new_f):
                if not os.path.exists(f):
                    sys.exit(f'{k}: {f} が無い（先に --out {args.diff} で切り出す）')
            cur = json.load(open(cur_f, encoding='utf-8'))
            new = json.load(open(new_f, encoding='utf-8'))
            if len(cur['bbox']) != len(new['bbox']):
                sys.exit(f'{k}: コマの数が違う（いま {len(cur["bbox"])}、新しい方 {len(new["bbox"])}）')
            d = max(max(abs(a[q] - b[q]) for q in 'xywh') for a, b in zip(cur['bbox'], new['bbox']))
            worst = max(worst, d)
            head = ' '.join(f'{q} {cur[q]}→{new[q]}' for q in ('cw', 'ch', 'ax', 'ay', 'n') if cur[q] != new[q]) or '（コマの大きさ・足元は同じ）'
            print(f'{k}: {head}  体の枠の差の最大 {d}px')
        print(f'{len(keys)} 枚。体の枠の差の最大 {worst}px。')
        return
    if not args.apply and not args.out:
        sys.exit('--out <フォルダ> か --apply を付ける')
    # 途中で止まって一部だけ書きかわらないよう、原本がそろっているかを先に見る
    need = [(k, q['src']) for k in keys for q in (sheets[k], sheets[k].get('swap')) if q]
    lost = [f'{k}: {src}' for k, src in need if not os.path.exists(os.path.join(ROOT, src))]
    if lost:
        sys.exit('原本が無い（絵を作ったPCでだけ動く）：\n  ' + '\n  '.join(lost))
    for k in keys:
        s = sheets[k]
        name, out = target(k, None if args.apply else args.out)
        os.makedirs(out, exist_ok=True)
        # 確認用の絵（通常版と魔法少女は名前が同じなので、置き場所を分ける）
        pv = os.path.join(ROOT, 'imagegen', '_preview', 'mahou' if k.startswith('mahou/') else '') if args.apply else os.path.join(out, '_pv')

        def cut(q, to):
            cmd = [sys.executable, os.path.join(HERE, 'slice-sheet.py'), os.path.join(ROOT, q['src']), name,
                   '--cols', str(q['cols']), '--rows', str(q['rows']), '--out', to] + q['flags'] + ['--preview-dir', pv]
            r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', cwd=ROOT)
            if r.returncode != 0:
                sys.exit(f'{k}: 切り出しに失敗\n{r.stdout}\n{r.stderr}')

        # 入れ替えるコマを先に切り出す（失敗したときに、入れ替え前の絵が残らないように）
        if s.get('swap'):
            with tempfile.TemporaryDirectory() as tmp:
                cut(s['swap'], tmp)
                cut(s, out)
                swap_frames(out, name, (tmp, name), s['swap']['to'])
        else:
            cut(s, out)
        print(f'{k}: {s["src"]} → {os.path.relpath(out, ROOT) if args.apply else out}')


if __name__ == '__main__':
    main()
