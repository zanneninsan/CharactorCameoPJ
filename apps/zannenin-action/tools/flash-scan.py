# 動画の明滅を数える（読むだけ。動画は変えない）。ffmpeg・ffprobe・node と numpy が要る。
#   python tools/flash-scan.py <動画>                          そのまま測る
#   python tools/flash-scan.py <動画> --veil 1.0-2.8:0.3:0.3   幕（始まり-終わり:濃さ:入りと抜けの秒）を重ねたつもりで測る。いくつでも書ける
#   python tools/flash-scan.py <動画> --game                   ゲームの設定（src/movie-veil.js）の幕を重ねて測る
#   python tools/flash-scan.py --check                         幕の設定がある動画を全部、設定どおりに重ねて測る。測り方2通り・コマ落ち・幕だけも見る。1つでも超えたら、終わりの番号が 1
#   … --drop  コマ落ちのまね（下）でも数える。--rgb   灰色に直した明るさでなく、赤・緑・青から求めた相対輝度で測る。--short  1行だけ出す
# 数え方：256×144 に縮め、相対輝度に直し、32×18 のますごとの平均を取る。輝度が 0.1 以上 上がった／下がった（暗いほうが 0.8 未満）所を、変わり目とする。
#   画面全体の明滅：同じ向きに変わったますが、画面の 25% 以上になった変わり目（となりのコマをまとめる）を並べ、1秒の窓で「向きの入れかわり÷2」を1回とする
#   同じ場所の明滅：1つのますの中で、1秒に3回を超えて明滅したますが、画面の何％あるか（窓ごとに数えた、いちばん多い所）
# 幕：黒い半透明を重ねると、画面の値（ガンマつき）が (1−濃さ) 倍になる。相対輝度は、それを直した値で求める（輝度に直接掛けるのではない。濃さ 0.3 で、輝度は約 0.45 倍）。
#   コマ落ち（--drop）：再生が追いつかず、前のコマが残った場合のまね。10・20・30% の割合で、60とおりずつ（乱数は毎回同じ）。落ち方しだいで、全コマのときより多くなる
#   入りと抜けの計算は src/movie-veil.js の veilAt をそのまま使う（二重に書かない）
import argparse, json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
GW, GH, C = 32, 18, 8
W, H = GW * C, GH * C
TH, DARK, AREA, LIMIT = 0.1, 0.8, 0.25, 3
sys.stdout.reconfigure(encoding='utf-8')


def node(code, data):
    p = subprocess.run(['node', '--input-type=module', '-e', "import { VEILS, veilAt } from './src/movie-veil.js'; import fs from 'node:fs'; const d = JSON.parse(fs.readFileSync(0, 'utf8')); console.log(JSON.stringify(" + code + '))'], cwd=ROOT, input=json.dumps(data).encode(), capture_output=True)
    if p.returncode:
        sys.exit(p.stderr.decode('utf-8', 'replace'))
    return json.loads(p.stdout)


def game_veils():
    return node('VEILS', None)


# コマの速さ：動画に書いてある、平均の値
def probe_fps(path):
    s = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', str(path)], capture_output=True, check=True, text=True).stdout.strip().strip(',')
    a, b = s.split('/')
    return float(a) / float(b)


# ますごとの値を、幕の濃さを変えて何度でも測れるように、縮めた画面の値（0〜255）のまま返す
def frames(path, rgb=False):
    ch, fmt = (3, 'rgb24') if rgb else (1, 'gray')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-an', '-vf', f'scale={W}:{H}:flags=area,format={fmt}', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, ch)


def blocks(px, alphas):
    out = np.empty((len(px), GH * GW))
    base = np.arange(256) / 255.0
    weight = np.array([0.2126, 0.7152, 0.0722]) if px.shape[3] == 3 else np.array([1.0])
    for i, f in enumerate(px):
        v = base * (1 - alphas[i])
        lut = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
        out[i] = (lut[f] @ weight).reshape(GH, C, GW, C).mean(axis=(1, 3)).ravel()
    return out


# ますごとの変わり目。上がった・下がった（コマ×ます）
def turns(blk):
    n, b = blk.shape
    ref, d = blk[0].copy(), np.zeros(b, int)
    up, dn = np.zeros((n, b), bool), np.zeros((n, b), bool)
    for i in range(1, n):
        f = blk[i]
        u, w = (d <= 0) & (f - ref > TH) & (ref < DARK), (d >= 0) & (ref - f > TH) & (f < DARK)
        up[i], dn[i] = u, w
        ref = np.where(u | w, f, np.where(d > 0, np.maximum(ref, f), np.where(d < 0, np.minimum(ref, f), ref)))
        d = np.where(u, 1, np.where(w, -1, d))
    return up, dn


def events(up, dn, fps, area):
    n, k = len(up), max(1, round(fps / 30))  # 前後にまとめるコマの数（約 1/30 秒ぶん）
    upf, dnf, ev = up.mean(1), dn.mean(1), []
    for i in range(1, n):
        s = slice(max(0, i - k), i + k + 1)
        u, w = up[s].any(0).mean(), dn[s].any(0).mean()
        if u >= area and u >= w and 0 < upf[i] == upf[s].max(): ev.append((i, 1, u))
        elif w >= area and 0 < dnf[i] == dnf[s].max(): ev.append((i, -1, w))
    return [e for j, e in enumerate(ev) if j == 0 or e[1] != ev[j - 1][1]]  # 向きが入れかわった所だけ


def busiest(t, n, fps):
    win = max(1, round(fps)); c = np.zeros(n + 1); c[[x + 1 for x in t]] = 1; c = c.cumsum()
    s = [(c[min(n, a + win)] - c[a]) / 2 for a in range(max(1, n - win + 1))]
    return max(s), int(np.argmax(s))


def scan(px, fps, spans):
    n = len(px)
    al = node('d.t.map((t) => veilAt(d.s, t))', {'s': spans, 't': [i / fps for i in range(n)]}) if spans else [0] * n
    blk = blocks(px, al); up, dn = turns(blk); ev = events(up, dn, fps, AREA)
    best, at = busiest([e[0] for e in ev], n, fps)
    # 同じ場所：ますごとに、1秒の窓の中の変わり目を数える（変わり目は、上がり・下がりがかならず交互）
    win = max(1, round(fps)); c = np.vstack([np.zeros((1, blk.shape[1])), (up | dn).cumsum(0)])
    rows = [((c[min(n, a + win)] - c[a]) / 2 > LIMIT).mean() for a in range(max(1, n - win + 1))]
    return {'n': n, 'fps': fps, 'ev': ev, 'best': float(best), 'at': at / fps, 'same': float(max(rows)), 'sameAt': int(np.argmax(rows)) / fps, 'mean': float(blk.mean()), 'blk': blk}


def dropped(r, tries=60):
    n, fps, rng, out = r['n'], r['fps'], np.random.default_rng(1), []
    for p in (0.1, 0.2, 0.3):
        for _ in range(tries):
            keep = rng.random(n) >= p; keep[0] = True
            up, dn = turns(r['blk'][np.maximum.accumulate(np.where(keep, np.arange(n), 0))])
            out.append(busiest([e[0] for e in events(up, dn, fps, AREA)], n, fps)[0])
    return out


def report(name, r, short=False):
    f = r['fps']
    print(f"{name}：{'超える' if r['best'] > LIMIT else '収まる'}。画面の{AREA:.0%}以上の明滅は、多い1秒で {r['best']:g}回（{r['at']:.2f}〜{r['at'] + 1:.2f}秒）。1秒に{LIMIT}回を超える場所は、画面の {r['same']:.0%}（{r['sameAt']:.2f}秒から）。{f:g}コマ／秒、{r['n'] / f:.2f}秒、平均の輝度 {r['mean']:.3f}")
    if not short:
        print('  変わり目：' + ' '.join(f"{i / f:.2f}s{'上' if d > 0 else '下'}{a:.0%}" for i, d, a in r['ev']))


# 幕そのものが、新しい明滅にならないか：明るさの変わらない画面（黒から白まで）に重ねて数える
def veil_only(fps, n, spans):
    px = np.broadcast_to(np.linspace(0, 255, GW).round().astype(np.uint8).repeat(C)[None, None, :, None], (n, H, W, 1))
    up, dn = turns(blocks(px, node('d.t.map((t) => veilAt(d.s, t))', {'s': spans, 't': [i / fps for i in range(n)]})))
    t = [i for i in range(n) if (up[i] | dn[i]).any()]
    return sum(busiest([i for i in t if (up | dn)[i, x]], n, fps)[0] > 1 for x in range(GW)), max((up | dn).sum(0)), t


def span(s):
    p = s.split(':'); a, b = p[0].split('-')
    return {'from': float(a), 'to': float(b), 'a': float(p[1]), 'fade': float(p[2]) if len(p) > 2 else 0.3}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('movie', nargs='*')
    ap.add_argument('--veil', nargs='+', type=span, default=[])
    for k in ('game', 'check', 'rgb', 'short', 'drop'): ap.add_argument(f'--{k}', action='store_true')
    o = ap.parse_args(); over = False
    veils = game_veils() if o.game or o.check else {}
    for m in (list(veils) if o.check else o.movie):
        path = ROOT / m if o.check else Path(m)
        try: key = path.resolve().relative_to(ROOT).as_posix()
        except ValueError: key = ''
        spans = o.veil or veils.get(key, [])
        r = scan(frames(path, o.rgb), probe_fps(path), spans); over |= r['best'] > LIMIT
        report(f"{path.name}{'（幕あり）' if spans else ''}", r, o.short)
        if o.check:
            c = scan(frames(path, not o.rgb), r['fps'], spans); over |= c['best'] > LIMIT
            report('  もう一つの測り方（--rgb の逆）', c, True)
        if o.check or o.drop:
            d = dropped(r); hit = sum(x > LIMIT for x in d); over |= hit > 0
            print(f'  コマ落ち：{len(d)}とおりのうち、超えたのは {hit}。いちばん多い1秒で {max(d):g}回')
        if spans:
            bad, most, _ = veil_only(r['fps'], r['n'], spans); over |= bad > 0
            print(f'  幕だけ（明るさの変わらない画面に重ねる）：いちばん多い明るさで、変わり目は全体で {most} 回。1秒に1回を超える明るさは {bad} とおり')
    return 1 if o.check and over else 0


if __name__ == '__main__':
    sys.exit(main())
