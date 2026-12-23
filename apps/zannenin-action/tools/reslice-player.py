#!/usr/bin/env python3
"""残念院さん（通常版・魔法少女）の動きのシートを、決まった指定で切り出し直す。

シートごとの原本と切り出しの指定は tools/player-sheets.json にある
（指定を1つでも変えると、コマの大きさ・足元の位置が変わって、当たりや絵の位置がずれる）。

    python tools/reslice-player.py --out <フォルダ>       仮の場所へ切り出す（<フォルダ>/z と <フォルダ>/mahou）
    python tools/reslice-player.py --apply                assets/sprites へ切り出す（上書き）
    python tools/reslice-player.py --apply p-move mahou/p-wand   名前を指定して一部だけ
    python tools/reslice-player.py --diff <フォルダ>      仮の場所の JSON を、いまの assets と比べる

原本（imagegen/…）はリポジトリに入れていないので、絵を作ったPCでだけ動く。
切り出したあとは python tools/check-lash.py で、まつ毛が黒くなっていないかを測る。
"""
import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def target(key, out):
    sub, name = ('mahou', key.split('/', 1)[1]) if key.startswith('mahou/') else ('', key)
    if out is None:
        return name, os.path.join(ROOT, 'assets', 'sprites', sub) if sub else os.path.join(ROOT, 'assets', 'sprites')
    return name, os.path.join(out, sub or 'z')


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
    lost = [f'{k}: {sheets[k]["src"]}' for k in keys if not os.path.exists(os.path.join(ROOT, sheets[k]['src']))]
    if lost:
        sys.exit('原本が無い（絵を作ったPCでだけ動く）：\n  ' + '\n  '.join(lost))
    for k in keys:
        s = sheets[k]
        name, out = target(k, None if args.apply else args.out)
        os.makedirs(out, exist_ok=True)
        cmd = [sys.executable, os.path.join(HERE, 'slice-sheet.py'), os.path.join(ROOT, s['src']), name,
               '--cols', str(s['cols']), '--rows', str(s['rows']), '--out', out] + s['flags']
        # 確認用の絵（通常版と魔法少女は名前が同じなので、置き場所を分ける）
        pv = os.path.join(ROOT, 'imagegen', '_preview', 'mahou' if k.startswith('mahou/') else '') if args.apply else os.path.join(out, '_pv')
        cmd += ['--preview-dir', pv]
        r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
        if r.returncode != 0:
            sys.exit(f'{k}: 切り出しに失敗\n{r.stdout}\n{r.stderr}')
        print(f'{k}: {s["src"]} → {os.path.relpath(out, ROOT) if args.apply else out}')


if __name__ == '__main__':
    main()
