#!/usr/bin/env python3
"""python tools/character-art.test.py（apps/zannenin-action で。十数秒）

キャラの絵の仕上げ（clean-character-art.py）とまとめた検査（check-character-art.py）を、作り物の小さなリポジトリで通す。
ゲームの絵は読むだけで、変えない。
"""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

APP = Path(__file__).resolve().parent.parent
REPO = APP.parent.parent


def art(seed):
    """粒を乗せた、2コマのシート。"""
    rng = np.random.default_rng(seed)
    im = np.zeros((120, 200, 4), np.uint8)
    for x in (10, 110):
        im[10:110, x:x + 80, :3] = np.clip(np.rint(200 + rng.normal(0, 1, (100, 80, 3))), 0, 255)
        im[10:110, x:x + 80, 3] = 255
        im[10:110, x, 3] = 120
    return im


META = {'cw': 100, 'ch': 120, 'cols': 2, 'n': 2, 'ax': 50, 'ay': 110, 'bbox': [{'x': 10, 'y': 10, 'w': 80, 'h': 100}] * 2}


def sha1(p):
    return hashlib.sha1(p.read_bytes()).hexdigest()[:10]


class CleanCharacterArt(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        repo = Path(self.tmp.name)
        self.app = repo / 'apps' / 'zannenin-action'
        (self.app / 'tools').mkdir(parents=True)
        shutil.copytree(REPO / 'tools' / 'art-cleanup' / 'artcleanup', repo / 'tools' / 'art-cleanup' / 'artcleanup',
                        ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copy(APP / 'tools' / 'clean-character-art.py', self.app / 'tools')
        shutil.copy(APP / 'art-cleanup.config.json', self.app)
        (repo / '.gitignore').write_text('imagegen/\n__pycache__/\n', 'utf-8')
        for i, c in enumerate(('zannenin', 'hanabi', 'erise', 'niku', 'oto', 'vanilla')):
            d = self.folder(c)
            d.mkdir(parents=True, exist_ok=True)
            Image.fromarray(art(i)).save(d / 'p-move.png')
            (d / 'p-move.json').write_text(json.dumps(META), 'utf-8')
        self.heads = self.app / 'tools' / 'proportion-heads.json'
        self.heads.write_text('{\n "hanabi": {\n  "p-move": {"sum":"%s","head":[[1,2,3,4],null]}\n }\n}\n' % sha1(self.folder('hanabi') / 'p-move.png'), 'utf-8')
        self.git('init', '-q')
        self.git('add', '-A')
        self.git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'x')

    def tearDown(self):
        shutil.rmtree(self.tmp.name, ignore_errors=True)
        self.tmp.cleanup()

    def folder(self, c):
        d = self.app / 'assets' / 'sprites'
        return d if c == 'zannenin' else d / c

    def git(self, *a):
        subprocess.run(['git', *a], cwd=self.tmp.name, check=True, capture_output=True)

    def run_tool(self, *a):
        return subprocess.run([sys.executable, str(self.app / 'tools' / 'clean-character-art.py'), *a], cwd=self.app, capture_output=True, encoding='utf-8')

    def test_make_does_not_touch_the_game(self):
        f = self.folder('hanabi') / 'p-move.png'
        raw = f.read_bytes()
        r = self.run_tool('hanabi', 'zannenin')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(f.read_bytes(), raw)
        a, b = np.asarray(Image.open(f)), np.asarray(Image.open(self.app / 'imagegen/cleanup/hanabi/p-move.png'))
        self.assertEqual(a.shape, b.shape)
        self.assertTrue(np.array_equal(a[..., 3], b[..., 3]))
        self.assertFalse(np.array_equal(a, b))
        self.assertTrue((self.app / 'imagegen/cleanup/hanabi/report.md').is_file())

    def test_apply_swaps_and_keeps_marks_fresh(self):
        f = self.folder('hanabi') / 'p-move.png'
        self.assertNotEqual(self.run_tool('hanabi', '--apply').returncode, 0)       # 写しを作る前
        self.assertEqual(self.run_tool('hanabi', '--no-compare').returncode, 0)
        meta = f.with_suffix('.json').read_bytes()
        r = self.run_tool('hanabi', '--apply')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(f.read_bytes(), (self.app / 'imagegen/cleanup/hanabi/p-move.png').read_bytes())
        self.assertEqual(f.with_suffix('.json').read_bytes(), meta)
        self.assertEqual(json.loads(self.heads.read_text('utf-8'))['hanabi']['p-move'], {'sum': sha1(f), 'head': [[1, 2, 3, 4], None]})
        r = self.run_tool('hanabi', '--apply')                                        # もう替わっている
        self.assertNotEqual(r.returncode, 0)
        r = self.run_tool('hanabi')                                                   # 仕上げた絵への重ねがけ
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('もう仕上げてある', r.stderr)

    def test_apply_refuses_unsaved_work(self):
        f = self.folder('zannenin') / 'p-move.png'
        Image.fromarray(art(9)).save(f)
        raw = f.read_bytes()
        self.assertEqual(self.run_tool('zannenin', '--no-compare').returncode, 0)
        r = self.run_tool('zannenin', '--apply')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('Git', r.stderr)
        self.assertEqual(f.read_bytes(), raw)

    def test_listed_characters_stop(self):
        for args in (['oto'], ['vanilla'], ['niku'], ['oto', '--include', 'oto'], ['vanilla', '--include', 'vanilla'], ['hanabi', 'vanilla']):
            r = self.run_tool(*args)
            self.assertNotEqual(r.returncode, 0, args)
            self.assertIn('対象外', r.stderr)
        self.assertFalse((self.app / 'imagegen').exists())
        self.assertEqual(self.run_tool('niku', '--include', 'niku', '--no-compare').returncode, 0)
        self.assertEqual(self.run_tool('erise', '--no-compare').returncode, 0)

    def test_no_line_mode_on_sheets(self):
        for c in ('zannenin', 'hanabi', 'erise'):
            r = self.run_tool(c, '--mode', 'line')
            self.assertNotEqual(r.returncode, 0, c)
            self.assertIn('まつ毛', r.stderr)
        self.assertFalse((self.app / 'imagegen').exists())

    def test_fringe_copies_cannot_go_into_the_game(self):
        f = self.folder('hanabi') / 'p-move.png'
        raw = f.read_bytes()
        self.assertEqual(self.run_tool('hanabi', '--fringe', 'soft', '--no-compare').returncode, 0)
        r = self.run_tool('hanabi', '--apply')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('候補', r.stderr)
        self.assertEqual(f.read_bytes(), raw)

    def test_flat_is_only_for_listed_colors_and_not_for_the_game(self):
        f = self.folder('zannenin') / 'p-move.png'
        raw = f.read_bytes()
        self.assertIn('flat', self.run_tool('hanabi', '--flat', 'mid').stderr)       # 色の決まっていないキャラ
        self.assertEqual(self.run_tool('zannenin', '--flat', 'mid', '--no-compare').returncode, 0)
        r = self.run_tool('zannenin', '--apply')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('候補', r.stderr)
        self.assertEqual(f.read_bytes(), raw)

    def test_from_folder_to_folder(self):
        """まだゲームに入れていない絵に、フォルダからフォルダへ。もとの絵と、よその絵は書き替えない。"""
        src, out = Path(self.tmp.name) / 'kouho', Path(self.tmp.name) / 'dekita'
        src.mkdir()
        Image.fromarray(art(7)).save(src / 'p-run.png')
        (src / 'p-run.json').write_text(json.dumps(META), 'utf-8')
        raw = (src / 'p-run.png').read_bytes()
        go = ('--from', str(src), '--out', str(out), '--flat', 'mid', '--no-compare')
        for bad in (('zannenin', '--from', str(src)), ('zannenin', 'hanabi', *go), ('zannenin', *go, '--apply'),
                    ('zannenin', '--from', str(src), '--out', str(src)), ('vanilla', *go), ('hanabi', *go)):
            self.assertNotEqual(self.run_tool(*bad).returncode, 0, bad)
        self.assertFalse(out.exists())
        for _ in range(2):                                                            # かけ直しは、できる
            r = self.run_tool('zannenin', *go)
            self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sorted(p.name for p in out.iterdir()), ['p-run.cleanup.json', 'p-run.json', 'p-run.png', 'report.md'])
        self.assertEqual((out / 'p-run.json').read_bytes(), (src / 'p-run.json').read_bytes())
        self.assertEqual((src / 'p-run.png').read_bytes(), raw)
        (out / 'p-run.cleanup.json').unlink()                                         # この道具が作った物か、分からない
        r = self.run_tool('zannenin', *go)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('別のフォルダ', r.stderr)

    def test_stays_out_of_the_sprites_folder(self):
        self.assertNotEqual(self.run_tool('hanabi', '--out', str(self.folder('hanabi'))).returncode, 0)
        self.assertNotEqual(self.run_tool('../sprites').returncode, 0)


def check_tool():
    import importlib.util
    spec = importlib.util.spec_from_file_location('check_character_art', APP / 'tools/check-character-art.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class RealTable(unittest.TestCase):
    def test_check_tool_wants_everything_the_game_reads(self):
        # ホームは bbox[0].h をそのまま読む。欠けた .json を ok にしない
        import copy
        m = check_tool()
        for f in (APP / 'assets/sprites').rglob('p-*.png'):
            meta = json.loads(f.with_suffix('.json').read_text('utf-8'))
            with Image.open(f) as im:
                w, h = im.size
            self.assertEqual(m.frame_faults(f.stem, meta, (h, w)), [], str(f))
        good = json.loads((APP / 'assets/sprites/p-move.json').read_text('utf-8'))
        shape = (good['ch'] * -(-good['n'] // good['cols']), good['cw'] * good['cols'])

        def broken(fn):
            x = copy.deepcopy(good)
            fn(x)
            return x
        for why, fn in {
            'bbox が無い': lambda x: x.pop('bbox'), 'bbox が空': lambda x: x.update(bbox=[]), 'bbox が1つ足りない': lambda x: x['bbox'].pop(),
            '1つが null': lambda x: x['bbox'].__setitem__(0, None), 'h が無い': lambda x: x['bbox'][0].pop('h'), '高さ0': lambda x: x['bbox'][0].update(h=0),
            'はみ出す': lambda x: x['bbox'][0].update(x=x['cw']), 'ay が無い': lambda x: x.pop('ay'), 'コマが足りない': lambda x: x.update(n=7, bbox=x['bbox'][:7]),
            '列がちがう': lambda x: x.update(cols=x['cols'] // 2),
        }.items():
            self.assertTrue(m.frame_faults('p-move', broken(fn), shape), why)

    def test_real_config_covers_real_folders(self):
        sys.path.insert(0, str(REPO / 'tools' / 'art-cleanup'))
        from artcleanup import files
        for c in ('oto', 'vanilla', 'non', 'fio', 'niku'):
            for f in [*(APP / 'assets/sprites' / c).glob('p-*.png'), *(APP / 'assets/ui' / c).glob('*.jpg')]:
                with self.assertRaises(files.Refused, msg=str(f)):
                    files.guard(f)
        for ok in ('assets/sprites/p-move.png', 'assets/sprites/erise/p-move.png', 'assets/ui/mahou/result-clear.jpg'):
            files.guard(APP / ok)
        for ok in ('assets/ui/hanabi/cutin-special.jpg', 'assets/ui/nike/ending.jpg', 'assets/ui/erise/title-kv.jpg'):
            files.guard(APP / ok, mode='line')
        for ng in ('assets/ui/result-clear.jpg', 'assets/ui/mahou/result-clear.jpg', 'assets/ui/upa/cutin-tea.jpg', 'assets/sprites/hanabi/p-move.png',
                   'imagegen/hanabi-p-move-a/image.png', 'imagegen/result-clear-a/image.png'):
            with self.assertRaises(files.Refused, msg=ng):
                files.guard(APP / ng, mode='line')

    def test_check_tool_wants_each_characters_own_sheets(self):
        # キャラ定義の sheets（はなびの札など）が欠けると、ゲームで選べない。optSheets（p-trans）は無くても遊べる
        m = check_tool()
        chars = m.characters()
        have = {f.stem for f in (APP / 'assets/sprites/hanabi').glob('p-*.png')}
        self.assertEqual(m.missing(chars['hanabi'], have - {'p-trans'}), [])
        self.assertEqual(m.missing(chars['hanabi'], have - {'p-card', 'p-run'}), ['p-run', 'p-card'])
        for cid, c in chars.items():
            self.assertEqual(m.missing(c, {f.stem for f in (APP / 'assets/sprites' / (c['key'] or '')).glob('p-*.png')}), [], cid)

    def test_check_tool_rejects_unknown(self):
        r = subprocess.run([sys.executable, str(APP / 'tools/check-character-art.py'), 'dareka'], capture_output=True, encoding='utf-8')
        self.assertNotEqual(r.returncode, 0)


if __name__ == '__main__':
    unittest.main()
