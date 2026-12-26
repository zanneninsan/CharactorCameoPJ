"""python tools/art-cleanup/tests/test_art_cleanup.py（リポジトリのルートで。数秒）"""
import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from artcleanup import core, files, flat, fringe, metrics  # noqa: E402

CELL = 160


def cell(seed):
    """粒とムラを乗せた、線つきの丸い絵（透けるふちつき）。真ん中に、黒い線と、淡い灰色の線（白いまつ毛の代わり）。"""
    rng = np.random.default_rng(seed)
    big = np.full((CELL * 4, CELL * 4, 3), (250, 224, 208), np.uint8)
    cv2.rectangle(big, (0, CELL * 2), (CELL * 4, CELL * 4), (60, 58, 72), -1)
    cv2.line(big, (150, 120), (500, 200), (30, 26, 34), 10, cv2.LINE_AA)
    cv2.line(big, (180, 230), (470, 262), (190, 180, 180), 7, cv2.LINE_AA)
    mask = np.zeros((CELL * 4, CELL * 4), np.uint8)
    cv2.circle(mask, (CELL * 2, CELL * 2), CELL * 2 - 40, 255, -1)
    rgb = cv2.resize(big, (CELL, CELL), interpolation=cv2.INTER_AREA).astype(np.float32)
    a = cv2.resize(mask, (CELL, CELL), interpolation=cv2.INTER_AREA)
    rgb += rng.normal(0, 0.8, rgb.shape) + cv2.GaussianBlur(rng.normal(0, 8, rgb.shape).astype(np.float32), (0, 0), 3)
    return np.dstack([np.clip(np.rint(rgb), 0, 255).astype(np.uint8), a])


def sheet(n=4):
    cols, rows = 2, (n + 1) // 2
    im = np.zeros((rows * CELL, cols * CELL + 6, 4), np.uint8)
    im[:, -6:] = (9, 8, 7, 255)     # コマの外の画素（触られないことを見る）
    for i in range(n):
        im[i // cols * CELL:(i // cols + 1) * CELL, i % cols * CELL:(i % cols + 1) * CELL] = cell(i)
    return im, {'cw': CELL, 'ch': CELL, 'cols': cols, 'n': n}


class Core(unittest.TestCase):
    def test_alpha_and_soft_pixels_never_change(self):
        im = cell(1)
        for mode in core.MODES:
            for s in core.STRENGTH:
                out = core.clean_rgba(im, mode, s)
                self.assertEqual(out.shape, im.shape)
                self.assertTrue(np.array_equal(out[..., 3], im[..., 3]))
                soft = im[..., 3] < 255
                self.assertTrue(np.array_equal(out[soft], im[soft]))

    def test_grain_goes_down_and_lines_stay(self):
        im = cell(2)
        m = metrics.flat_mask(im)
        base = metrics.flat_noise(im, m)
        got = [metrics.flat_noise(core.clean_rgba(im, 'smooth', s), m) for s in ('weak', 'mid', 'strong')]
        self.assertLess(got[0]['grain'], base['grain'] * 0.8)
        self.assertLess(got[1]['grain'], base['grain'] * 0.7)
        self.assertLessEqual(got[1]['grain'], got[0]['grain'])
        self.assertLessEqual(got[2]['mottle'], got[1]['mottle'])
        big = np.hstack([cell(s) for s in range(4)])        # 線の長さが足りるように、並べて測る
        a, b = metrics.lines(big)['dark'], metrics.lines(core.clean_rgba(big, 'smooth', 'mid'))['dark']
        self.assertAlmostEqual(a['contrast'], b['contrast'], delta=2)
        self.assertAlmostEqual(a['width'], b['width'], delta=0.1)

    def test_faint_lines_survive(self):
        """服のひだのような、地との差が小さい細い線が、どの強さでも消えない（1.0.0 で、残念院さんのスカートのひだが消えた）。"""
        rng = np.random.default_rng(7)
        big = np.full((480, 480, 3), (47, 42, 42), np.uint8)
        for i in range(5):
            cv2.line(big, (90 + 70 * i, 20), (60 + 85 * i, 460), (34, 30, 30), 5, cv2.LINE_AA)
        im = cv2.resize(big, (120, 120), interpolation=cv2.INTER_AREA).astype(np.float32)
        im = np.clip(np.rint(im + rng.normal(0, 0.6, im.shape)), 0, 255).astype(np.uint8)
        for mode in core.MODES:
            for s in core.STRENGTH:
                self.assertGreater(metrics.change(im, core.clean_rgba(im, mode, s))['thin_kept_pct'], 98, (mode, s))

    def test_line_mode_leaves_pale_lines(self):
        im = cell(3)
        a, b = core.clean_rgba(im, 'smooth', 'strong').astype(int), core.clean_rgba(im, 'line', 'strong').astype(int)
        d = np.abs(a - b).max(-1)
        self.assertGreater(d[25:55].max(), 5)         # 黒い線は締まる
        self.assertEqual(d[56:70, 50:110].max(), 0)   # 淡い線は変わらない

    def test_same_input_same_output(self):
        im = cell(4)
        for mode in core.MODES:
            self.assertTrue(np.array_equal(core.clean_rgba(im, mode, 'mid'), core.clean_rgba(im, mode, 'mid')))

    def test_cells_are_independent(self):
        im, meta = sheet()
        cells = files.cells_of(meta, im.shape)
        out = core.clean_cells(im, cells, 'line', 'mid')
        for x, y, w, h in cells:
            self.assertTrue(np.array_equal(out[y:y + h, x:x + w], core.clean_rgba(im[y:y + h, x:x + w], 'line', 'mid')))
        self.assertTrue(np.array_equal(out[:, -6:], im[:, -6:]))

    def test_opaque_flat_and_empty(self):
        flat = np.full((40, 50, 3), 128, np.uint8)
        self.assertTrue(np.array_equal(core.clean_rgba(flat, 'line', 'strong'), flat))
        empty = np.zeros((20, 20, 4), np.uint8)
        self.assertTrue(np.array_equal(core.clean_rgba(empty), empty))
        with self.assertRaises(ValueError):
            core.clean_rgba(flat, 'smooth', 'mid', nazo=1)


def strand():
    """紫の髪の束（輪郭に、緑抜きの残りのくすんだ緑）。右に、緑の布・金の細いふちの赤い札・水色の光の線。"""
    im = np.zeros((90, 260, 4), np.uint8)
    im[10:80, 10:50] = (54, 62, 40, 120)                       # 透けるふち
    im[11:79, 11:49] = (54, 62, 40, 255)                       # そのすぐ内側も、緑が残っている
    im[13:77, 13:47] = (120, 80, 150, 255)
    im[10:80, 80:120] = (90, 190, 130, 255)
    im[10:80, 150:190] = (236, 205, 90, 255)
    im[13:77, 153:187] = (140, 30, 50, 255)
    for x in (80, 150):
        im[[10, 79], x:x + 40, 3] = im[10:80, [x, x + 39], 3] = 120
    im[40:50, 210:250] = 255
    for i in range(6):
        im[39 - i, 210:250] = im[50 + i, 210:250] = (0, 250, 240, 230 - 38 * i)
    return im


class Fringe(unittest.TestCase):
    def test_green_rim_goes_and_only_the_rim_changes(self):
        im = strand()
        self.assertGreater(fringe.measure(im[:, :60])['soft'], 50)
        for place in fringe.DEPTH:
            out = fringe.defringe(im, place)
            self.assertTrue(np.array_equal(out[..., 3], im[..., 3]))
            self.assertFalse(((out != im).any(-1) & ~fringe.rim(im[..., 3], fringe.DEPTH[place])).any())
            self.assertLess(fringe.measure(out[:, :60])['soft'], 1)
            y0, y1 = (core.luma(v[..., :3].astype(np.float32)) for v in (im, out))
            self.assertLess(np.abs(y0 - y1).max(), 1)                                     # 線の濃さは同じ
        self.assertGreater(fringe.measure(fringe.defringe(im, 'soft')[:, :60])['ring'], 10)
        self.assertLess(fringe.measure(fringe.defringe(im, 'ring')[:, :60])['ring'], 1)

    def test_own_green_gold_and_light_stay(self):
        im = strand()
        for place in fringe.DEPTH:
            self.assertTrue(np.array_equal(fringe.defringe(im, place)[:, 60:], im[:, 60:]), place)

    def test_off_by_default_and_needs_alpha(self):
        im = strand()
        soft = im[..., 3] < 255
        self.assertTrue(np.array_equal(core.clean_rgba(im)[soft], im[soft]))
        with self.assertRaises(ValueError):
            fringe.defringe(im[..., :3])


CLOTH = [(50, 47, 47, 24)]


def cloth(haze=3.0):
    """もやもやの乗った黒い布。影の段・細いひだ・金の飾り・黒い線つき。右に、同じ色の小さい瞳。"""
    y, x = np.mgrid[0:120, 0:200].astype(np.float32)
    im = np.zeros((120, 200, 4), np.float32)
    wave = haze * np.sin(x / 9 + 1) * np.sin(y / 11)
    im[10:110, 10:150] = (50, 47, 47, 255)
    im[10:110, 10:60, :3] -= 14                                # 影の段
    im[10:110, 10:150, :3] += wave[10:110, 10:150, None]
    im[10:110, 100:102, :3] -= 9                               # ひだ
    im[80:86, 10:150, :3] = (240, 180, 40)                     # 金の飾り
    im[10:110, 125:128, :3] = 8                                # 主線
    im[30:90, 160:195] = (250, 225, 215, 255)
    im[50:58, 170:178, :3] = (50, 47, 47)                      # 瞳
    return np.clip(np.rint(im), 0, 255).astype(np.uint8)


class Flat(unittest.TestCase):
    def test_haze_goes_and_the_design_stays(self):
        im, clean = cloth(), cloth(0)
        lab = flat.regions(im, CLOTH)
        last = flat.haze(im, lab)
        self.assertGreater(last, 1)
        for s in flat.STRENGTH:
            out = flat.flatten_rgba(im, CLOTH, s)
            self.assertLess(flat.haze(out, lab), last * 0.9, s)                          # 強いほど減る
            last = flat.haze(out, lab)
            self.assertLess(abs(flat.tone(out, lab) - flat.tone(im, lab)), 0.5)           # 濃さは変わらない
            self.assertTrue(np.array_equal(out[..., 3], im[..., 3]))
            for part in (np.s_[82:84, 12:148], np.s_[12:78, 126], np.s_[:, 155:]):        # 金・主線・顔と瞳
                self.assertTrue(np.array_equal(out[part], im[part]), s)
            y = core.luma(out[..., :3].astype(np.float32))[12:78]
            self.assertAlmostEqual(float((y[:, 66:90].mean(1) - y[:, 30:54].mean(1)).mean()), 14, delta=1.5)      # 影の段
            self.assertGreater(float((y[:, [97, 104]].mean(1) - y[:, 100:102].mean(1)).mean()), 7.5)              # ひだ
        self.assertLess(np.abs(flat.flatten_rgba(clean, CLOTH, 'strong').astype(int) - clean).max(), 2)

    def test_soft_shading_does_not_turn_into_steps(self):
        ramp = np.linspace(38, 60, 200)[None, :, None] * np.ones((120, 1, 3))
        im = np.rint(ramp + np.random.default_rng(4).normal(0, 0.5, ramp.shape)).astype(np.uint8)
        for s in flat.STRENGTH:
            self.assertLessEqual(metrics.steps(flat.flatten_rgba(core.clean_rgba(im), CLOTH, s)), 0.05, s)

    def test_other_colors_are_untouched(self):
        im = cloth()
        self.assertTrue(np.array_equal(flat.flatten_rgba(im, [(90, 160, 220, 20)], 'strong'), im))
        self.assertIsNone(flat.haze(im, flat.regions(im, [(90, 160, 220, 20)])))


class Steps(unittest.TestCase):
    def test_soft_shading_does_not_turn_into_steps(self):
        """なだらかな影に粒が乗った面を仕上げても、2階調以上の段は出ず、影の濃さも変わらない。"""
        x = np.linspace(0, 1, 240)[None, :, None]
        for a, b in (((250, 224, 208), (232, 196, 184)), ((250, 250, 252), (226, 228, 240))):      # 肌・白い布
            ramp = (np.array(a) + (np.array(b) - np.array(a)) * x) * np.ones((160, 1, 1))
            im = np.clip(np.rint(ramp + np.random.default_rng(3).normal(0, 0.8, ramp.shape)), 0, 255).astype(np.uint8)
            self.assertGreater(metrics.steps(im), 5)
            for s in core.STRENGTH:
                out = core.clean_rgba(im, 'smooth', s)
                self.assertLessEqual(metrics.steps(out), 0.05, s)
                off = cv2.blur(out.astype(np.float32), (9, 9)) - ramp
                self.assertLess(np.abs(off[8:-8, 8:-8]).max(), 1.6, s)


class Cli(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.src = self.dir / 'in'
        self.src.mkdir()
        self.im, meta = sheet()
        Image.fromarray(self.im).save(self.src / 'p-run.png')
        (self.src / 'p-run.json').write_text(json.dumps(meta), 'utf-8')
        self.raw = (self.src / 'p-run.png').read_bytes()

    def tearDown(self):
        self.tmp.cleanup()

    def run_cli(self, *args):
        return subprocess.run([sys.executable, str(HERE / 'cleanup.py'), *map(str, args)], capture_output=True, encoding='utf-8')

    def test_writes_copy_record_and_compare(self):
        out = self.dir / 'out'
        r = self.run_cli(self.src, '--out', out, '--compare', '--report')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual((self.src / 'p-run.png').read_bytes(), self.raw)
        got = np.asarray(Image.open(out / 'p-run.png'))
        self.assertEqual(got.shape, self.im.shape)
        self.assertTrue(np.array_equal(got[..., 3], self.im[..., 3]))
        rec = json.loads((out / 'p-run.cleanup.json').read_text('utf-8'))
        self.assertEqual((rec['cells'], rec['mode'], rec['strength'], rec['version']), (4, 'smooth', 'mid', core.VERSION))
        self.assertEqual(rec['source_sha256'], files.sha(self.src / 'p-run.png'))
        self.assertNotIn(str(self.dir.name), json.dumps(rec))      # フォルダの場所を書かない
        for f in ('report.md', 'report.json', 'compare/p-run.png', 'compare/p-run-strip.png'):
            self.assertTrue((out / f).is_file(), f)
        self.assertNotEqual(self.run_cli(self.src, '--out', out).returncode, 0)            # 前の結果を、黙って消さない
        r = self.run_cli(out / 'p-run.png', '--out', self.dir / 'twice')
        self.assertNotEqual(r.returncode, 0)                                              # 重ねがけを止める
        self.assertIn('もう仕上げてある', r.stderr)

    def test_never_overwrites_the_source(self):
        r = self.run_cli(self.src, '--out', self.src, '--overwrite')
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual((self.src / 'p-run.png').read_bytes(), self.raw)

    def test_outputs_never_land_on_each_other(self):
        (self.src / 'compare').mkdir()
        for name in ('a.png', 'compare/a.png'):
            Image.fromarray(cell(6)).save(self.src / name)
        out = self.dir / 'out'
        for extra in ([], ['--overwrite']):
            r = self.run_cli(self.src, '--out', out, '--compare', *extra)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('重なる', r.stderr)
            self.assertFalse(out.exists())
        self.assertEqual(self.run_cli(self.src, '--out', out).returncode, 0)       # 比べ絵を出さなければ、重ならない
        flat = self.dir / 'flat'
        flat.mkdir()
        for name in ('b.png', 'b-strip.png'):
            Image.fromarray(cell(6)).save(flat / name)
        self.assertIn('重なる', self.run_cli(flat, '--out', self.dir / 'o3', '--compare').stderr)

    def test_stops_on_listed_art(self):
        rules = {'names': {'tomaru': {'rule': 'never', 'reason': '理由A'}, 'hazusu': {'rule': 'ask', 'reason': '理由B'},
                           'yoshi': {'rule': 'ok', 'reason': '理由C'}}}
        (self.dir / files.CONFIG).write_text(json.dumps(rules), 'utf-8')
        for name in ('tomaru', 'hazusu', 'yoshi'):
            (self.dir / name).mkdir()
            Image.fromarray(cell(5)).save(self.dir / name / 'a.png')
        out = self.dir / 'o'
        r = self.run_cli(self.src, self.dir / 'tomaru', '--out', out, '--include', 'tomaru')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('理由A', r.stderr)
        self.assertFalse(out.exists())                                                    # ほかの絵も書かずに止まる
        self.assertNotEqual(self.run_cli(self.dir / 'hazusu', '--out', out).returncode, 0)
        self.assertEqual(self.run_cli(self.dir / 'hazusu', '--out', out, '--include', 'hazusu').returncode, 0)
        self.assertEqual(self.run_cli(self.dir / 'yoshi', '--out', self.dir / 'o2').returncode, 0)
        self.assertEqual(files.rules_for(self.src / 'p-run.png'), [])

    def test_line_mode_only_where_the_table_allows(self):
        rules = {'line': {'rule': 'never', 'reason': '理由L', 'sheet': '(^|[-_/])p-[a-z]'},
                 'names': {'kuro': {'rule': 'ok', 'line': 'still'}, 'shiro': {'rule': 'ok', 'line': 'never'}}}
        (self.dir / files.CONFIG).write_text(json.dumps(rules), 'utf-8')
        for name in ('kuro-cutin', 'shiro-cutin', 'kuro-shiro', 'cutin', 'kuro-p-run'):
            Image.fromarray(cell(5)).save(self.dir / f'{name}.png')
        Image.fromarray(self.im).save(self.dir / 'kuro-move.png')
        (self.dir / 'kuro-move.json').write_bytes((self.src / 'p-run.json').read_bytes())
        for name in ('shiro-cutin', 'kuro-shiro', 'cutin', 'kuro-p-run', 'kuro-move'):
            f = self.dir / f'{name}.png'
            files.guard(f)                                                                # 色面だけなら通る
            with self.assertRaisesRegex(files.Refused, '理由L'):
                files.guard(f, ('shiro', 'kuro'), 'line')                                 # --include でも外せない
        r = self.run_cli(self.dir / 'kuro-cutin.png', self.dir / 'cutin.png', '--out', self.dir / 'o', '--mode', 'line')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('理由L', r.stderr)
        self.assertFalse((self.dir / 'o').exists())
        self.assertEqual(self.run_cli(self.dir / 'kuro-cutin.png', '--out', self.dir / 'o', '--mode', 'line').returncode, 0)
        self.assertEqual(json.loads((self.dir / 'o' / 'kuro-cutin.cleanup.json').read_text('utf-8'))['strength'], 'weak')
        rules['names']['kuro']['line'] = 'nazo'
        (self.dir / files.CONFIG).write_text(json.dumps(rules), 'utf-8')
        with self.assertRaises(files.Refused):
            files.guard(self.dir / 'kuro-cutin.png')

    def test_strong_line_must_be_asked_for(self):
        r = self.run_cli(self.src, '--out', self.dir / 'o', '--mode', 'line', '--strength', 'mid')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('--strong-line', r.stderr)
        self.assertEqual(files.pick_strength('line', 'strong', True), 'strong')
        self.assertEqual([files.pick_strength(m, None) for m in core.MODES], ['mid', 'weak'])

    def test_fringe_option_is_recorded(self):
        Image.fromarray(strand()).save(self.dir / 'a.png')
        r = self.run_cli(self.dir / 'a.png', '--out', self.dir / 'o', '--fringe', 'soft', '--report')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads((self.dir / 'o' / 'a.cleanup.json').read_text('utf-8'))['fringe'], 'soft')
        got = np.asarray(Image.open(self.dir / 'o' / 'a.png'))
        self.assertTrue(np.array_equal(got[..., 3], strand()[..., 3]))
        self.assertLess(fringe.measure(got[:, :60])['soft'], 1)
        Image.fromarray(strand()[..., :3]).save(self.dir / 'b.png')
        self.assertIn('ふち', self.run_cli(self.dir / 'b.png', '--out', self.dir / 'o', '--fringe', 'soft').stderr)

    def test_flat_needs_a_color_and_is_recorded(self):
        Image.fromarray(cloth()).save(self.dir / 'kuro.png')
        f, o = self.dir / 'kuro.png', self.dir / 'o'
        self.assertIn('flat', self.run_cli(f, '--out', o, '--flat', 'mid').stderr)          # 色が決まっていない
        self.assertIn('4つの数字', self.run_cli(f, '--out', o, '--flat', 'mid', '--flat-color', '50,47').stderr)
        self.assertIn('一緒に', self.run_cli(f, '--out', o, '--flat-color', '50,47,47,24').stderr)
        self.assertFalse(o.exists())
        r = self.run_cli(f, '--out', o, '--flat', 'mid', '--flat-color', '50,47,47,24', '--report')
        self.assertEqual(r.returncode, 0, r.stderr)
        rec = json.loads((o / 'kuro.cleanup.json').read_text('utf-8'))
        self.assertEqual((rec['flat']['strength'], rec['flat']['colors']), ('mid', [[50, 47, 47, 24]]))
        self.assertLess(rec['numbers']['after']['haze'], rec['numbers']['before']['haze'])
        (self.dir / files.CONFIG).write_text(json.dumps({'names': {'kuro': {'rule': 'ok', 'flat': [[50, 47, 47, 24]]}}}), 'utf-8')
        self.assertEqual(self.run_cli(f, '--out', self.dir / 'o2', '--flat', 'mid').returncode, 0)
        self.assertEqual((o / 'kuro.png').read_bytes(), (self.dir / 'o2' / 'kuro.png').read_bytes())

    def test_deep_color_png_is_refused(self):
        """16ビットの RGB・RGBA は、Pillow では8ビットに見える。黙って階調を落とさない。"""
        def chunk(k, d):
            return struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
        for kind, n in ((2, 3), (6, 4), (0, 1)):
            raw = b''.join(bytes(1) + np.arange(8 * n, dtype='>u2').tobytes() for _ in range(8))
            f = self.dir / f'deep{kind}.png'
            f.write_bytes(bytes([137, 80, 78, 71, 13, 10, 26, 10]) + chunk(b'IHDR', struct.pack('>IIBBBBB', 8, 8, 16, kind, 0, 0, 0))
                          + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
            Image.open(f).load()                                                          # 絵としては正しい
            with self.assertRaisesRegex(files.Refused, '8ビットより深い'):
                files.load(f)

    def test_bad_sheet_json_is_refused(self):
        (self.src / 'p-run.json').write_text(json.dumps({'cw': 999, 'ch': 9, 'cols': 9, 'n': 9}), 'utf-8')
        r = self.run_cli(self.src, '--out', self.dir / 'out')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('合わない', r.stderr)


if __name__ == '__main__':
    unittest.main()
