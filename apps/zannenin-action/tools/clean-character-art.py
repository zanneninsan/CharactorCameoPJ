#!/usr/bin/env python3
"""キャラの絵の仕上げ（粒・塗りムラを取り、主線を締める）を、キャラの名前でまとめてかける。

本体はリポジトリのルートの tools/art-cleanup（方式・強さ・数字の見方は、そこの README）。この道具は、
動きのシートの切り出しの .json を見て1コマずつかけ、絵の大きさとコマの位置を1画素も動かさない。
ふつうに走らせたときは、ゲームの絵を変えない（imagegen/cleanup/<キャラ>/ に、仕上げた写しと比べ絵を出すだけ）。

使い方（apps/zannenin-action で）:
  python tools/clean-character-art.py hanabi                     全部の動きのシートに、既定（色面だけ・中）でかける
  python tools/clean-character-art.py hanabi hanabi-2p --sheets p-move,p-run --strength weak
  python tools/clean-character-art.py hanabi --fringe soft        ふちの緑抜きの残りも直す（候補の段。比べ絵まで）
  python tools/clean-character-art.py zannenin --apply           出してある写しを、ゲームの絵と入れ替える（採用が決まってから）
  python tools/clean-character-art.py zannenin --flat mid         黒い服のゆるい濃淡（もやもや）も取る（候補の段。比べ絵まで）
  python tools/clean-character-art.py zannenin --from 入力 --out 出力 --flat mid
      まだゲームに入れていない絵（描き直しの候補など）に、フォルダからフォルダへかける。入力は、切り出した p-*.png と .json の
      並んだフォルダ。出力には、同じ名前の絵と .json の写しが並ぶ。もとの絵は書き替えず、出力に自分で作った物でない絵があれば止まる

キャラの名前は assets/sprites/ のフォルダの名前（残念院さんは zannenin）。
対象外のキャラ（静見おと・バニラ・大鹿ニク）では、理由を出して止まる。動きのシートに主線の処理（--mode line）はかけない。
決まりの表は art-cleanup.config.json。

--apply は、次のときだけ入れ替える：写しが、いまのゲームの絵から作った物である／いまの絵が Git に入っていて、直しかけでない
（あとで元へ戻せる）／大きさとアルファが同じ。頭の印（tools/proportion-heads.json）の絵の要約も、合わせて書き替える。
カットイン・顔・一枚絵（JPEG）は、縮めて圧縮したあとの絵でなく、生成の原本 PNG に tools/art-cleanup/cleanup.py をかけてから、
tools/pack-ui.py で作る。
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent.parent
SPRITES = ROOT / 'assets' / 'sprites'
HEADS = ROOT / 'tools' / 'proportion-heads.json'
sys.path.insert(0, str(REPO / 'tools' / 'art-cleanup'))
from artcleanup import core, files  # noqa: E402


def folder(char):
    return SPRITES if char == 'zannenin' else SPRITES / char


def sheets_of(char, want=(), src=None):
    d = folder(char)
    if not re.fullmatch(r'[a-z0-9-]+', char) or not d.is_dir():
        sys.exit(f'{char}：assets/sprites/ にフォルダが無い')
    d = src or d
    got = {f.stem: f for f in sorted(d.glob('p-*.png'))}
    if not got:
        sys.exit(f'{char}：動きの絵（p-*.png）が無い')
    lost = [n for n in want if n not in got]
    if lost:
        sys.exit(f'{char}：その名前の動きの絵が無い：{"、".join(lost)}')
    return [got[n] for n in (want or got)]


def guard(jobs, include, mode):
    ng = {}
    for char, f in jobs:
        try:
            files.guard(f, include, mode)
            files.guard(folder(char) / f.name, include, mode)      # --from の絵にも、そのキャラの決まりを当てる
        except files.Refused as e:
            ng.setdefault(f'{char}：{e}')
    if ng:
        sys.exit('対象外の絵がある。何も書かずに止める\n  ' + '\n  '.join(ng))


def place(jobs, a):
    """--from のときの、書く前の確かめ。もとの絵や、この道具が作った物でない絵の上には書かない。"""
    for char, f in jobs:
        dst = a.out / f.name
        if not files.sheet_meta(f):
            sys.exit(f'{f.name}：切り出しの .json が無い（コマの位置が分からない）')
        if dst.exists() and not (a.out / f'{f.stem}.cleanup.json').is_file():
            sys.exit(f'{dst}：この道具が作った物でない絵がある。--out を別のフォルダにする')


def make(jobs, a):
    label = files.label(a.mode, a.strength, a.fringe, (a.flat,) if a.flat else None)
    try:
        even = {f: (a.flat, files.flat_colors(folder(char) / f.name, char)) if a.flat else None for char, f in jobs}
    except files.Refused as e:
        sys.exit(str(e))
    rows = {}
    for char, f in jobs:
        out = a.out if a.source else a.out / char
        meta = files.sheet_meta(f)
        if not meta:
            sys.exit(f'{char}/{f.stem}：切り出しの .json が無い（コマの位置が分からない）')
        try:
            src, dst, cells, extra = files.process(f, a.mode, a.strength, None, meta, rim=a.fringe, even=even[f])
        except files.Refused as e:
            sys.exit(f'{char}/{f.stem}：{e}')
        files.save(out / f.name, dst, a.mode, a.strength, extra['icc'], a.fringe, even[f])
        num = files.measure(src, dst, cells, colors=even[f] and even[f][1])
        rec = files.record(f, out / f.name, a.mode, a.strength, None, cells, num, rim=a.fringe, even=even[f])
        (out / f'{f.stem}.cleanup.json').write_text(json.dumps(rec, ensure_ascii=False, indent=1) + '\n', 'utf-8', newline='\n')
        if a.source:
            (out / f'{f.stem}.json').write_bytes(f.with_suffix('.json').read_bytes())
        if not a.no_compare:
            (out / 'compare').mkdir(exist_ok=True)
            files.compare_image(src, dst, label).save(out / 'compare' / f'{f.stem}.png')
            files.strip_image(src, dst, cells, label).save(out / 'compare' / f'{f.stem}-strip.png')
        rows.setdefault(char, []).append((f.stem, num))
        b, c = num['before'], num['after']
        print(f'{char}/{f.stem}\t粒 {b["grain"]} → {c["grain"]}\tムラ {b["mottle"]} → {c["mottle"]}\tアルファの変化 {num["change"]["alpha_px"]}'
              + (f'\tもやもや {b["haze"]} → {c["haze"]}' if a.flat else '')
              + ('\t★ 平らな色面に段が増えた。--strength weak で比べる' if files.banded(num) else ''), flush=True)
    for char, r in rows.items():
        p = (a.out if a.source else a.out / char) / 'report.md'
        p.write_text(f'# {char} の仕上げの数字（{label}、版 {core.VERSION}）\n\n{files.table(r)}\n', 'utf-8', newline='\n')
        print(f'比べ絵と表：{p.parent}')


def clean_in_git(f):
    """Git に入っていて、直しかけでない。"""
    r = subprocess.run(['git', 'ls-files', '--error-unmatch', str(f)], cwd=ROOT, capture_output=True)
    s = subprocess.run(['git', 'status', '--porcelain', '--', str(f)], cwd=ROOT, capture_output=True)
    return r.returncode == 0 and s.returncode == 0 and not s.stdout.strip()


def swap_sum(text, char, sheet, old, new):
    """頭の印の、そのキャラ・そのシートの sum だけを書き替える（ほかの書式は変えない）。印が無いか、前から古いときは、そのまま。"""
    data = json.loads(text)
    if ((data.get(char) or {}).get(sheet) or {}).get('sum') != old:
        return text, False
    hits = [m.start(1) for m in re.finditer(r'"sum"\s*:\s*"(' + re.escape(old) + r')"', text)]
    for at in hits:      # 同じ要約が2か所にあっても、書き替えたあとの中身で確かめて選ぶ
        t = text[:at] + new + text[at + len(old):]
        d = json.loads(t)
        if d[char][sheet]['sum'] == new:
            return t, True
    return text, False


def apply(jobs, a):
    plan = []
    for char, f in jobs:
        new, rec = a.out / char / f.name, a.out / char / f'{f.stem}.cleanup.json'
        if not new.is_file() or not rec.is_file():
            sys.exit(f'{char}/{f.stem}：仕上げた写しが無い。先に --apply なしで作り、比べ絵を見る')
        r = json.loads(rec.read_text('utf-8'))
        if r.get('fringe'):
            sys.exit(f'{char}/{f.stem}：ふちの色を直す段は、まだ候補。採用が決まるまで、入れ替えない')
        if r.get('flat'):
            sys.exit(f'{char}/{f.stem}：もやもや取りの段は、まだ候補。採用が決まるまで、入れ替えない')
        if r['source_sha256'] != files.sha(f):
            sys.exit(f'{char}/{f.stem}：写しを作ったあとに、ゲームの絵が変わっている。作り直す')
        if r['output_sha256'] != files.sha(new):
            sys.exit(f'{char}/{f.stem}：写しが、記録と違う（手を入れた？）。作り直す')
        if not clean_in_git(f):
            sys.exit(f'{char}/{f.stem}：いまの絵が Git に入っていない（か、直しかけ）。元へ戻せないので、入れ替えない')
        x, y = files.load(f)[0], files.load(new)[0]
        if x.shape != y.shape or not np.array_equal(x[..., 3], y[..., 3]):
            sys.exit(f'{char}/{f.stem}：大きさか切り抜き（アルファ）が違う。入れ替えない')
        plan.append((char, f, new.read_bytes()))
    heads = HEADS.read_text('utf-8') if HEADS.exists() else ''
    for char, f, raw in plan:
        old = hashlib.sha1(f.read_bytes()).hexdigest()[:10]
        f.write_bytes(raw)
        moved = False
        if heads:
            heads, moved = swap_sum(heads, char, f.stem, old, hashlib.sha1(raw).hexdigest()[:10])
        print(f'{char}/{f.stem}：入れ替えた' + ('（頭の印の要約も）' if moved else ''))
    if heads:
        HEADS.write_text(heads, 'utf-8', newline='\n')
    print('\n次にやる事：\n'
          '  1. WebP で配っているキャラ（src/webp-sheets.js）は python tools/make-webp.py <キャラ>\n'
          '  2. src/assets.js の ASSET_VER を変える\n'
          '  3. python tools/check-character-art.py <キャラ>\n'
          '  4. 画面で動きを見る。原本から切り出し直すと仕上げは消えるので、そのときは、かけ直す')


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('chars', nargs='+')
    ap.add_argument('--sheets', default='', help='このシートだけ（コンマ区切り。例 p-move,p-run）')
    ap.add_argument('--mode', choices=core.MODES, default='smooth')
    ap.add_argument('--strength', choices=list(core.STRENGTH))
    ap.add_argument('--fringe', choices=list(files.FRINGE_JP), help='緑抜きの残りの、ふちの色も直す（soft＝透ける画素だけ、ring＝内側2画素まで）')
    ap.add_argument('--flat', choices=list(files.FLAT_JP), help='もともと1色で塗る色面の、ゆるい濃淡（もやもや）も取る')
    ap.add_argument('--from', dest='source', type=Path, help='ゲームの絵の代わりに、このフォルダの絵にかける（キャラは1体だけ。--out も書く）')
    ap.add_argument('--out', type=Path, default=ROOT / 'imagegen' / 'cleanup')
    ap.add_argument('--no-compare', action='store_true', help='比べ絵を出さない（速い）')
    ap.add_argument('--include', action='append', default=[], metavar='名前', help='表で外してある絵にもかける（oto・vanilla は、これでもかけられない）')
    ap.add_argument('--apply', action='store_true', help='出してある写しを、ゲームの絵と入れ替える')
    a = ap.parse_args()
    a.strength = files.pick_strength(a.mode, a.strength)
    if a.out.resolve() == SPRITES or SPRITES in a.out.resolve().parents:
        sys.exit('--out を、ゲームの絵のフォルダの外にする')
    if a.source:
        if a.apply or len(a.chars) != 1 or a.out == ap.get_default('out'):
            sys.exit('--from は、キャラ1体と --out を書いて使う（--apply とは一緒に使わない）')
        if not a.source.is_dir():
            sys.exit(f'{a.source}：フォルダが無い')
        if a.out.resolve() == a.source.resolve():
            sys.exit('--out を、--from と別のフォルダにする（もとの絵を書き替えない）')
    want = [s for s in a.sheets.split(',') if s]
    jobs = [(c, f) for c in dict.fromkeys(a.chars) for f in sheets_of(c, want, a.source)]
    guard(jobs, a.include, a.mode)
    if a.source:
        place(jobs, a)
    (apply if a.apply else make)(jobs, a)


if __name__ == '__main__':
    main()
