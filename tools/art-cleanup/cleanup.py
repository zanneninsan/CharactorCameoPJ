#!/usr/bin/env python3
"""画像生成の絵に乗った粒・塗りムラを取り、主線を締める。もとの絵は変えず、別のフォルダへ PNG で書く。

使い方（リポジトリのルートで）:
  python tools/art-cleanup/cleanup.py 絵.png --out 出力のフォルダ
  python tools/art-cleanup/cleanup.py 絵のフォルダ --out 出力のフォルダ --mode line --strength weak --compare --report

  --mode smooth   色面の粒・ムラだけを取る（線の画素は元のまま）。迷ったらこちら
  --mode line     それに、主線の引き締めを足す
  --strength      weak（弱）／ mid（中）／ strong（強）
  --set 名前=数   強さの中の1つだけを替える（sigma_s・sigma_r・limit・keep・crisp・ink）
  --compare       もとと並べた比べ絵を <出力>/compare/ へ（動きのシートは、コマを順に並べた帯も）
  --report        粒・ムラ・線・変化の数字を <出力>/report.md と report.json へ

絵のとなりに切り出しの JSON（cw・ch・cols・n）があれば、動きのシートとみなして、コマごとに処理する（--no-cells で止める）。
絵の上のフォルダに art-cleanup.config.json があれば、そこに書かれた対象外の絵では止まる（どの絵も書かずに終わる）。
1枚ごとに、処理の記録 <名前>.cleanup.json（方式・強さ・版・もとの要約）を横に書く。仕上げ済みの絵は、重ねがけになるので断る。
"""
import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from artcleanup import core, files  # noqa: E402


def collect(inputs):
    """[(絵, 出力での相対の場所), …]。フォルダは、下のフォルダも見る。"""
    out = []
    for p in map(Path, inputs):
        if p.is_dir():
            got = sorted(f for f in p.rglob('*') if f.suffix.lower() in files.KINDS and f.is_file())
            if not got:
                sys.exit(f'{p}：絵が無い')
            out += [(f, f.relative_to(p)) for f in got]
        elif p.is_file():
            out.append((p, Path(p.name)))
        else:
            sys.exit(f'{p}：見つからない')
    return out


def compare_paths(out, rel):
    """比べ絵と、コマの帯の置き場所。"""
    c = out / 'compare' / rel.with_suffix('.png')
    return c, c.with_name(c.stem + '-strip.png')


def overrides(items):
    res = {}
    for s in items:
        k, _, v = s.partition('=')
        if k not in core.STRENGTH['mid']:
            sys.exit(f'--set：知らない名前「{k}」。使えるのは {"・".join(core.STRENGTH["mid"])}')
        try:
            res[k] = float(v)
        except ValueError:
            sys.exit(f'--set {k}：数字でない（{v}）')
        if not 0 <= res[k] <= 100 or (k in ('sigma_s', 'sigma_r', 'limit', 'keep') and res[k] <= 0):
            sys.exit(f'--set {k}：使える範囲の外（{v}）')
    return res


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('inputs', nargs='+', help='絵のファイルかフォルダ')
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--mode', choices=core.MODES, default='smooth')
    ap.add_argument('--strength', choices=list(core.STRENGTH), default='mid')
    ap.add_argument('--set', action='append', default=[], metavar='名前=数')
    ap.add_argument('--compare', action='store_true')
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--no-cells', action='store_true', help='切り出しの JSON を使わない')
    ap.add_argument('--again', action='store_true', help='仕上げ済みの絵にも、もう一度当てる（ふつうは使わない）')
    ap.add_argument('--overwrite', action='store_true', help='出力のフォルダにある前の結果を書き替える（もとの絵は、これでも書き替えない）')
    ap.add_argument('--include', action='append', default=[], metavar='名前', help='表で「ふだんは外す」になっている絵にもかける')
    a = ap.parse_args()
    over = overrides(a.set)
    jobs, dests = [], {}
    sources = collect(a.inputs)

    def where(p):
        return os.path.normcase(p.resolve())
    known = {where(f) for f, _ in sources}

    def reserve(p, who):
        """書く場所を、書きはじめる前に全部おさえる。もとの絵・ほかの出力・前の結果と重なれば、何も書かずに止まる。"""
        if where(p) in known:
            sys.exit(f'{p}：もとの絵と同じ場所。--out を別のフォルダにする')
        if where(p) in dests:
            sys.exit(f'{p}：書く場所が重なる（{dests[where(p)]} と {who}）。絵を分けて、別の --out へ出す')
        if p.exists() and not a.overwrite:
            sys.exit(f'{p}：もうある。別のフォルダにするか、--overwrite を付ける')
        dests[where(p)] = who
    for f, rel in sources:
        dst = (a.out / rel).with_suffix('.png')
        reserve(dst, f'{rel} の仕上げ')
        reserve(dst.with_suffix('.cleanup.json'), f'{rel} の記録')
        if a.compare:
            for p in compare_paths(a.out, rel):
                reserve(p, f'{rel} の比べ絵')
        jobs.append((f, rel, dst))
    if a.report:
        for name in ('report.md', 'report.json'):
            reserve(a.out / name, '数字の表')
    ng, notes = [], {}
    for f, rel, _ in jobs:
        try:
            notes.update(dict.fromkeys(files.guard(f, a.include)))
        except files.Refused as e:
            ng.append(f'{rel}：{e}')
    if ng:
        sys.exit('対象外の絵がある。何も書かずに止める\n  ' + '\n  '.join(ng))
    for n in notes:
        print(f'注意：{n}', file=sys.stderr)
    label = f'{files.MODE_JP[a.mode]}・{files.STRENGTH_JP[a.strength]}' + (f'（{", ".join(a.set)}）' if over else '')
    rows, bad = [], []
    for f, rel, dst in jobs:
        try:
            src, out, cells, extra = files.process(f, a.mode, a.strength, over, None if a.no_cells else files.sheet_meta(f), a.again)
        except (files.Refused, OSError) as e:
            print(f'✖ {rel}：{e}', file=sys.stderr)
            bad.append(str(rel))
            continue
        files.save(dst, out, a.mode, a.strength, extra['icc'])
        num = files.measure(src, out, cells) if a.report else None
        rec = files.record(f, dst, a.mode, a.strength, over, cells, num, rel.as_posix())
        dst.with_suffix('.cleanup.json').write_text(json.dumps(rec, ensure_ascii=False, indent=1) + '\n', 'utf-8', newline='\n')
        if num:
            rows.append((rel.as_posix(), num))
        if a.compare:
            c, strip = compare_paths(a.out, rel)
            c.parent.mkdir(parents=True, exist_ok=True)
            files.compare_image(src, out, label).save(c)
            if cells:
                files.strip_image(src, out, cells, label).save(strip)
        print(f'{rel} → {dst}' + (f'（{len(cells)}コマ）' if cells else ''), flush=True)
    if a.report and rows:
        (a.out / 'report.md').write_text(f'# 仕上げの数字（{label}、版 {core.VERSION}）\n\n{files.table(rows)}\n', 'utf-8', newline='\n')
        (a.out / 'report.json').write_text(json.dumps(dict(rows), ensure_ascii=False, indent=1) + '\n', 'utf-8', newline='\n')
        print(f'数字の表：{a.out / "report.md"}')
    if bad:
        sys.exit(f'処理しなかった絵 {len(bad)} 枚：{"、".join(bad)}')


if __name__ == '__main__':
    main()
