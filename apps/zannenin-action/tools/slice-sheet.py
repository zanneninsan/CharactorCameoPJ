#!/usr/bin/env python3
"""緑背景にポーズを格子状に並べた生成画像を、透過スプライトシートへ切り出す。

使い方:
  python tools/slice-sheet.py <入力png> <名前> --cols C --rows R [--scale 1.0] [--out assets/sprites]

行う処理は機械的なものだけ（緑抜き・縁の緑かぶり除去・切り出し・並べ直し・縮小）。
絵の線や形は変えない。

出力:
  <out>/<名前>.png   横 cols 列に等間隔のコマを並べた透過PNG
  <out>/<名前>.json  {cw, ch, cols, n, ax, ay, bbox:[{x,y,w,h}...]}
  imagegen/_preview/<名前>.png  確認用（濃い灰色の地／白の地の2段、基準点の赤十字、コマ番号）
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

PAD = 6
EDGE_BAND = 3          # 確実な背景からこの距離(px)以内だけ半透明を許す
SPILL_BAND = 3         # 緑かぶり除去をかける縁の幅(px)


def estimate_bg(rgb):
    """画像の外周から背景の緑を推定する。"""
    border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3),
                             rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
    d = border[:, 1] - np.maximum(border[:, 0], border[:, 2])
    green = border[d > 100]
    if len(green) == 0:
        return np.array([0., 255., 0.])
    return np.median(green, axis=0)


def key_green(rgb_u8, keep_cyan=False, keep_green=False):
    rgb = rgb_u8.astype(np.float32)
    bg = estimate_bg(rgb)
    bg_d = float(bg[1] - max(bg[0], bg[2]))
    d = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])

    # 前景色と背景緑の線形な混色とみなし、緑みの量からアルファを逆算する。
    hi = bg_d * 0.92     # これ以上の緑みは背景（色むらの分だけ少し下げる）
    lo = bg_d * 0.06     # これ以下は前景
    alpha = np.clip((hi - d) / (hi - lo), 0.0, 1.0)

    # 半透明は「緑の強い画素」のそばだけ。絵の内側（瞳など）の淡い緑みは不透明のまま。
    # 髪の毛の間・指の間の細い隙間は中心まで背景色にならないので、種は低めの閾値で取る。
    sure_bg = d >= bg_d * 0.35
    dist_bg = ndimage.distance_transform_edt(~sure_bg)
    alpha[dist_bg > EDGE_BAND] = 1.0
    alpha[alpha < 0.04] = 0.0

    # 縁の色を背景から分離（混色の逆算）し、残った緑かぶりを抑える。
    out = rgb.copy()
    a3 = alpha[..., None]
    semi = (alpha > 0.0) & (alpha < 1.0)
    with np.errstate(divide='ignore', invalid='ignore'):
        unmix = (rgb - (1.0 - a3) * bg[None, None, :]) / np.maximum(a3, 1e-3)
    unmix = np.clip(unmix, 0, 255)
    use_unmix = semi & (alpha >= 0.15)
    out[use_unmix] = unmix[use_unmix]

    band = (dist_bg <= SPILL_BAND) & (alpha > 0)
    # G の上限: 暖色(R>=B)は R、寒色(B>R・白銀髪の青み)は (R+B)/2。
    # G を B まで残すと髪の縁が水色になるため。
    r_, b_ = out[..., 0], out[..., 2]
    mx = np.where(r_ >= b_, r_, (r_ + b_) * 0.5)
    g = out[..., 1]
    if keep_cyan:
        # 水色・青緑を使う絵（髪、光の刃など）。青が赤よりはっきり強い画素は、もともと緑も強い色なので、
        # 緑を削ると青い縁になる。青の強さに応じて元の緑を残す（白銀など青みの弱い色は今までどおり削る）。
        # 背景と混ざった縁は、上の「混色の逆算」で緑を引いてあるので、逆算できた画素（alpha >= 0.15）と
        # 不透明な画素だけを対象にする。逆算していないごく薄い縁は、今までどおり削る。
        t = np.clip((b_ - r_ - 40.0) / 60.0, 0.0, 1.0)
        t = np.where(alpha >= 0.15, t, 0.0)
        mx = mx + (np.maximum(g, mx) - mx) * t
    if keep_green:
        # 淡い緑・暗い緑（ミントグリーン、チェックの深緑、葉）を使う絵用。縁の画素に、すぐ内側の画素と同じだけの緑みを残す。
        # 「すぐ内側」は、縁の帯より内側でいちばん近い画素。内側が白や赤なら残す緑みは 0 なので、今までどおり削る。
        # 帯の幅より細い物（細い毛先など）は、近くに内側の画素が無いので、今までどおり削る。
        inner = dist_bg > SPILL_BAND
        if inner.any():
            r0, g0, b0 = rgb[..., 0], rgb[..., 1], rgb[..., 2]
            ex = np.maximum(g0 - np.where(r0 >= b0, r0, (r0 + b0) * 0.5), 0.0)
            dist_in, idx = ndimage.distance_transform_edt(~inner, return_indices=True)
            allow = np.where(dist_in <= SPILL_BAND + 2, ex[idx[0], idx[1]], 0.0)
            mx = mx + allow
    out[..., 1] = np.where(band & (g > mx), mx, g)

    rgba =np.dstack([np.clip(out, 0, 255), alpha * 255.0]).round().astype(np.uint8)
    rgba[alpha == 0] = 0
    return rgba


def despill_all(rgba):
    """絵の全体で、G が R・B より強い画素の G を下げる（色合いの調整だけ。形は変えない）。"""
    f = rgba[..., :3].astype(np.float32)
    r_, g_, b_ = f[..., 0], f[..., 1], f[..., 2]
    mx = np.where(r_ >= b_, r_, (r_ + b_) * 0.5)
    m = (rgba[..., 3] > 0) & (g_ > mx)
    f[..., 1] = np.where(m, mx, g_)
    out = rgba.copy()
    out[..., :3] = np.clip(f, 0, 255).round().astype(np.uint8)
    return out


def group_frames(rgba, cols, rows):
    H, W = rgba.shape[:2]
    a = rgba[..., 3]
    mask = a > 0
    lab, nlab = ndimage.label(mask, structure=np.ones((3, 3)))
    if nlab == 0:
        return [], []
    idx = np.arange(1, nlab + 1)
    areas = ndimage.sum(mask, lab, idx)
    cms = ndimage.center_of_mass(mask, lab, idx)
    objs = ndimage.find_objects(lab)
    cell_w, cell_h = W / cols, H / rows
    cell_area = cell_w * cell_h
    tiny = max(12.0, cell_area * 0.0003)
    small = cell_area * 0.002
    far = 0.15 * min(cell_w, cell_h)

    cells = {}
    for i, (ar, (cy, cx), sl) in enumerate(zip(areas, cms, objs)):
        c = min(int(cx // cell_w), cols - 1)
        r = min(int(cy // cell_h), rows - 1)
        cells.setdefault(r * cols + c, []).append((i + 1, ar, sl))

    frames = []
    dropped = []
    bottoms = []      # 各コマの、元画像での下端の高さ（宙に浮いたコマの高さを残すのに使う）
    for k in range(cols * rows):
        comps = cells.get(k, [])
        if not comps:
            frames.append(None)
            bottoms.append(None)
            continue
        keep = [cp for cp in comps if cp[1] >= small]
        big = keep[:] if keep else [max(comps, key=lambda t: t[1])]
        keep = big[:]
        for cp in comps:
            if cp in keep:
                continue
            lid, ar, sl = cp
            if ar < tiny:
                dropped.append((k, int(ar)))
                continue
            # 本体（大きい成分）の外接矩形からの距離
            y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
            dmin = 1e9
            for _, _, bs in big:
                by0, by1, bx0, bx1 = bs[0].start, bs[0].stop, bs[1].start, bs[1].stop
                dx = max(bx0 - x1, x0 - bx1, 0)
                dy = max(by0 - y1, y0 - by1, 0)
                dmin = min(dmin, (dx * dx + dy * dy) ** 0.5)
            if dmin > far:
                dropped.append((k, int(ar)))
                continue
            keep.append(cp)
        ids = [cp[0] for cp in keep]
        fm = np.isin(lab, ids)
        ys, xs = np.nonzero(fm)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        crop = rgba[y0:y1, x0:x1].copy()
        crop[~fm[y0:y1, x0:x1]] = 0
        frames.append(crop)
        bottoms.append((k // cols, int(y1)))
    return frames, dropped, bottoms


def alpha_bbox(a, thr=0):
    ys, xs = np.nonzero(a > thr)
    if len(ys) == 0:
        return 0, 0, 0, 0
    return int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)


def face_front_x(f):
    """右向きの絵の、頭の高さ（上から2割）でいちばん右の画素。顔の前面にあたる。"""
    top = f[:max(1, int(f.shape[0] * 0.2)), :, 3] > 128
    xs = np.nonzero(top.any(axis=0))[0]
    return int(xs.max()) if len(xs) else f.shape[1] // 2


def feet_x(f):
    """足もと（下から6%）の、左右の端のまん中。"""
    h = f.shape[0]
    xs = np.nonzero((f[int(h * 0.94):, :, 3] > 128).any(axis=0))[0]
    return (int(xs.min()) + int(xs.max())) / 2 if len(xs) else f.shape[1] / 2


def build_sheet(frames, cols, lifts=None, anchor_face=False, feet=None):
    """lifts: コマごとの、地面からの浮き(px)。anchor_face: 横の位置を重心でなく顔の前面でそろえる
    （走りのように脚や髪が大きく動く絵で、頭が左右にぶれないようにする）。"""
    lifts = lifts or [0] * len(frames)
    info = []
    cxs = []
    for f in frames:
        a = f[..., 3].astype(np.float64)
        cxs.append((a.sum(axis=0) * np.arange(f.shape[1])).sum() / a.sum())
    if anchor_face:
        fxs = [face_front_x(f) for f in frames]
        off = float(np.mean([fx - cx for fx, cx in zip(fxs, cxs)]))
        cxs = [fx - off for fx in fxs]
    if feet:
        # 足もとでそろえるコマ（feet）と、重心のままのコマ。重心のコマは、足もとのコマでの「足もと−重心」の平均だけずらす（しっぽの重さのぶん）
        fx = {i: feet_x(frames[i]) for i in feet if i < len(frames)}
        off = float(np.mean([fx[i] - cxs[i] for i in fx])) if fx else 0.0
        cxs = [fx[i] if i in fx else cx + off for i, cx in enumerate(cxs)]
    for f, cx, lift in zip(frames, cxs, lifts):
        info.append((int(round(cx)), f.shape[1], f.shape[0] + lift))
    ax = max(cx for cx, w, h in info) + PAD
    right = max(w - cx for cx, w, h in info)
    ay = max(h for cx, w, h in info) + PAD
    cw = ax + right + PAD
    ch = ay + PAD
    n = len(frames)
    nrows = (n + cols - 1) // cols
    sheet = Image.new('RGBA', (cw * cols, ch * nrows), (0, 0, 0, 0))
    for i, (f, (cx, w, h)) in enumerate(zip(frames, info)):
        ox = (i % cols) * cw + ax - cx
        oy = (i // cols) * ch + ay - h
        sheet.paste(Image.fromarray(f, 'RGBA'), (ox, oy))
    return sheet, cw, ch, ax, ay


def scale_sheet(sheet, cw, ch, ax, ay, cols, n, s):
    if abs(s - 1.0) < 1e-9:
        return sheet, cw, ch, ax, ay
    ncw, nch = max(1, round(cw * s)), max(1, round(ch * s))
    nrows = (n + cols - 1) // cols
    out = Image.new('RGBA', (ncw * cols, nch * nrows), (0, 0, 0, 0))
    for i in range(n):
        c, r = i % cols, i // cols
        cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
        # 透過の縁が黒ずまないよう、乗算済みアルファで縮小する
        arr = np.asarray(cell).astype(np.float32)
        pm = arr.copy()
        pm[..., :3] *= arr[..., 3:4] / 255.0
        chans = [Image.fromarray(pm[..., k]).resize((ncw, nch), Image.LANCZOS) for k in range(4)]
        res = np.dstack([np.asarray(ch_) for ch_ in chans])
        al = np.clip(res[..., 3], 0, 255)
        rgb = np.where(al[..., None] > 0.5, res[..., :3] * 255.0 / np.maximum(al[..., None], 1e-3), 0)
        res = np.dstack([np.clip(rgb, 0, 255), al]).round().astype(np.uint8)
        res[res[..., 3] == 0] = 0
        out.paste(Image.fromarray(res, 'RGBA'), (c * ncw, r * nch))
    return out, ncw, nch, round(ax * s), round(ay * s)


def clean_edge(sheet, limit):
    """不透明度が limit 未満の、ほぼ見えないふちの画素の色を、周りの濃い画素の平均の色にする。不透明度（形）は変えない。

    --scale で縮めると、薄い画素の色が丸めで荒れ、本来ない赤紫などが混ざる。そのまま WebP の写しにすると、となりの見える画素へにじむ。
    """
    a = np.asarray(sheet).copy()
    f = a.astype(np.float64)
    al = f[..., 3]
    w = np.where(al >= limit, al, 0)
    near = ndimage.gaussian_filter(w, 1.5)
    m = (al > 0) & (al < limit) & (near > 1e-6)
    for k in range(3):
        a[..., k][m] = np.clip(np.round(ndimage.gaussian_filter(f[..., k] * w, 1.5)[m] / near[m]), 0, 255)
    return Image.fromarray(a, 'RGBA')


def make_preview(sheet, cw, ch, ax, ay, cols, n):
    W, H = sheet.size
    gap = 8
    prev = Image.new('RGB', (W, H * 2 + gap), (128, 128, 128))
    prev.paste((0x33, 0x33, 0x33), (0, 0, W, H))
    prev.paste((255, 255, 255), (0, H + gap, W, 2 * H + gap))
    prev.paste(sheet, (0, 0), sheet)
    prev.paste(sheet, (0, H + gap), sheet)
    d = ImageDraw.Draw(prev)
    try:
        font = ImageFont.truetype('arial.ttf', max(12, cw // 22))
    except OSError:
        font = ImageFont.load_default()
    arm = max(6, cw // 40)
    for band, grid, num in ((0, (90, 90, 90), (255, 255, 0)), (H + gap, (200, 200, 200), (0, 0, 200))):
        for i in range(n):
            c, r = i % cols, i // cols
            x0, y0 = c * cw, band + r * ch
            d.rectangle((x0, y0, x0 + cw - 1, y0 + ch - 1), outline=grid)
            px, py = x0 + ax, y0 + ay
            d.line((px - arm, py, px + arm, py), fill=(255, 0, 0), width=2)
            d.line((px, py - arm, px, py + arm), fill=(255, 0, 0), width=2)
            d.text((x0 + 4, y0 + 2), str(i), fill=num, font=font)
    return prev


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input')
    ap.add_argument('name')
    ap.add_argument('--cols', type=int, required=True)
    ap.add_argument('--rows', type=int, required=True)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--out', default='assets/sprites')
    ap.add_argument('--preview-dir', default='imagegen/_preview')
    ap.add_argument('--keep-air', action='store_true', help='各段でいちばん低いコマを地面とみなし、ほかのコマは元画像での浮きを残す（走り・跳びの宙に浮くコマ用）')
    ap.add_argument('--anchor-face', action='store_true', help='横の位置を、重心でなく顔の前面でそろえる（右向きの走り用）')
    ap.add_argument('--anchor-feet', default='', help='横の位置を、足もとのまん中でそろえるコマ（0始まり、コンマ区切り。all で全部）。片側に大きく張り出す物（太いしっぽなど）を持つキャラ用')
    ap.add_argument('--despill-all', action='store_true', help='絵の全体で、緑がかった色の緑みを抑える（緑を使わない絵に、緑かぶりが残ったとき用）')
    ap.add_argument('--clean-edge', type=int, help='不透明度がこの値（0〜255）未満の、ほぼ見えないふちの画素の色を、周りの色にそろえる。形は変えない。--scale で縮める絵を WebP の写しにするとき、ふちに赤紫の点がにじむのを防ぐ（目安 40）')
    ap.add_argument('--max-green', type=int, help='緑が赤・青より強い分の上限（0〜255）。緑を使わない絵の、細いすき間に残った緑を消す。値は、設定画でいちばん緑の強い色に合わせる')
    ap.add_argument('--keep-cyan', action='store_true', help='水色・青緑を使う絵用。縁の水色を青く削らずに残す（--despill-all とは一緒に使わない）')
    ap.add_argument('--keep-green', action='store_true', help='淡い緑・暗い緑（ミントグリーン、深緑）を使う絵用。縁の緑を、内側と同じ色みで残す（--despill-all とは一緒に使わない）')
    args = ap.parse_args()

    rgb = np.array(Image.open(args.input).convert('RGB'))
    if args.keep_cyan and args.despill_all:
        sys.exit('--keep-cyan と --despill-all は一緒に使えません（--despill-all は水色の緑みも下げて青くします）')
    if args.keep_green and args.despill_all:
        sys.exit('--keep-green と --despill-all は一緒に使えません（--despill-all は絵の中の緑も灰色にします）')
    rgba = key_green(rgb, keep_cyan=args.keep_cyan, keep_green=args.keep_green)
    if args.despill_all:
        rgba = despill_all(rgba)
    if args.max_green is not None:
        # 細いすき間（足の間など）に残った背景の緑を、絵の中の色の範囲まで下げる
        top = np.maximum(rgba[..., 0], rgba[..., 2]).astype(np.int16) + args.max_green
        rgba[..., 1] = np.minimum(rgba[..., 1].astype(np.int16), top).astype(rgba.dtype)
    frames, dropped, bottoms = group_frames(rgba, args.cols, args.rows)
    empty = [i for i, f in enumerate(frames) if f is None]
    if empty:
        print(f'警告: 中身のないマス {empty}（左上から0始まり）。そのマスは詰めて出力する', file=sys.stderr)
    bottoms = [b for b in bottoms if b is not None]
    frames = [f for f in frames if f is not None]
    if not frames:
        sys.exit('コマが見つからない')

    lifts = None
    if args.keep_air:
        ground = {}
        for r, y1 in bottoms:
            ground[r] = max(ground.get(r, 0), y1)
        lifts = [ground[r] - y1 for r, y1 in bottoms]
        print(f'浮き(px, 縮小前)={lifts}')

    sheet, cw, ch, ax, ay = build_sheet(frames, args.cols, lifts, args.anchor_face,
                                       range(len(frames)) if args.anchor_feet == 'all' else [int(v) for v in args.anchor_feet.split(',') if v])
    n = len(frames)
    sheet, cw, ch, ax, ay = scale_sheet(sheet, cw, ch, ax, ay, args.cols, n, args.scale)
    if args.clean_edge:
        sheet = clean_edge(sheet, args.clean_edge)

    sa = np.asarray(sheet)[..., 3]
    bboxes = []
    for i in range(n):
        c, r = i % args.cols, i // args.cols
        x, y, w, h = alpha_bbox(sa[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw])
        bboxes.append({'x': x, 'y': y, 'w': w, 'h': h})

    os.makedirs(args.out, exist_ok=True)
    os.makedirs(args.preview_dir, exist_ok=True)
    sheet.save(os.path.join(args.out, args.name + '.png'), optimize=True)
    meta = {'cw': cw, 'ch': ch, 'cols': args.cols, 'n': n, 'ax': ax, 'ay': ay, 'bbox': bboxes}
    with open(os.path.join(args.out, args.name + '.json'), 'w', encoding='utf-8') as fp:
        json.dump(meta, fp, ensure_ascii=False)
    make_preview(sheet, cw, ch, ax, ay, args.cols, n).save(os.path.join(args.preview_dir, args.name + '.png'))
    print(f'{args.name}: n={n} cw×ch={cw}×{ch} ax,ay={ax},{ay} h={[b["h"] for b in bboxes]} 捨てた小片={dropped}')


if __name__ == '__main__':
    main()
