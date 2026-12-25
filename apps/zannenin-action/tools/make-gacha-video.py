#!/usr/bin/env python3
"""ガチャの演出の動画（assets/gacha/gacha-r1〜r4.mp4）を、もとの動画と機械の絵から作る。2026-12-25。

使い方（apps/zannenin-action で）：python tools/make-gacha-video.py <もとの動画のフォルダ> <ガチャ機の絵> [--only r1]
  もとの動画（ユーザーの物。リポジトリには入れない）：Clip 8.mp4・Clip 10.mp4（「満足教幸運ガチャ」の機械）・Clip 1 (5).mp4（カプセルだけを切り抜く）
  ガチャ機の絵：machine.webp のもとになった、1254×1254 の絵

中身：機械（Clip 8）→ 切らずに下の段へ寄る → つまみが回る → 取り出し口からカプセルが落ちて、手前へ転がり出る
      → 継ぎ目から光って、上下に開く → 画面いっぱいの光（ここで、ゲームの側が景品の絵を出す）。
      極満足は、Clip 8 → Clip 10（虹のカプセルがあふれる）→ 虹のカプセルが1個、手前へ飛んできて開く。
寄りの場面の機械は、もとの絵そのまま（拡大と、つまみの円の中を回すだけ）。カプセルは Clip 1 (5) の、字の読めない5コマの切り抜き。色は段の色（RARITY）。
切る所や長さを変えたら、出てくる秒数（at・hot・cues）を assets/gacha/videos.json へ書き写し、README の表も直す。
"""
import argparse
import os
import subprocess

import cv2
import numpy as np

W, H, FPS = 1280, 720, 24
OUT = os.path.join('assets', 'gacha')
LIGHT = np.array([220, 247, 255], np.float32)      # 開ききった光の色（BGR。gacha-scene.js の #fff7dc と同じ）
# 段の色（BGR）。gacha-prizes.js の RARITY に合わせる（金は、黒い所で緑がかって見えないように、赤みを足した）。虹は None
TINT = {'r1': (255, 235, 222), 'r2': (255, 190, 90), 'r3': (62, 172, 255), 'r4': None}
# 寄りの場面の、カプセルのまわりの光の筋・火花の量。段が上がるほど増やす
POWER = {'r1': 0.6, 'r2': 1.0, 'r3': 1.6}
# 機械の絵の座標（1254×1254 の画素）
KNOB = (625.0, 853.0, 73)                          # つまみの中心と、回す円の半径
MOUTH = (520, 972, 738, 1122)                      # 取り出し口の内側（左・上・右・下）
PANEL_TOP = 742                                    # ここより下を、機械の絵に差し替える（窓は動画のまま）
# Clip 8 の、寄りはじめるコマでの機械の位置（絵 → 画面。大きさ・傾き(度)・絵の (627, 1041) が来る所）。SIFT で合わせて測った
POSE = {22: (0.583, 0.6, 638.3, 600.7), 56: (0.589, -0.2, 639.5, 601.5), 76: (0.581, -0.3, 638.1, 591.6)}
# Clip 1 (5) の、字の読めないカプセル（コマ → 中心と半径）。ほかのコマは「残念院」と読める字が出る
CAPS = {101: (637.5, 395.5, 127.0), 102: (637.5, 390.5, 128.0), 103: (640.5, 393.5, 127.0), 108: (637.5, 383.5, 258.0), 109: (641.0, 381.0, 258.0)}
SPIN = [101, 101, 102, 102, 103, 103, 108, 108, 109, 109]
# 寄りの場面の時刻表（コマ）
T_PUSH, T_KNOB, T_MOVE, T_DROP, T_ROLL, T_HOLD, T_OPEN, T_END = 0, 4, 13, 17, 26, 35, 41, 47

rng = np.random.default_rng(814)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def out(x):
    return 1 - (1 - np.clip(x, 0, 1)) ** 3


def read(path, a, b):
    """a〜b コマ（両端を含む）を読む"""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'trim=start_frame={a}:end_frame={b + 1},setpts=N/{FPS}/TB', '-r', str(FPS),
                          '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True, check=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    assert len(f) == b - a + 1, (path, a, b, len(f))
    return [x.astype(np.float32) for x in f]


def warp(im, m, border=cv2.BORDER_REPLICATE):
    return cv2.warpAffine(im, np.float32(m), (W, H), flags=cv2.INTER_CUBIC if abs(m[0][0]) > 0.9 else cv2.INTER_AREA, borderMode=border)


# ---- カプセル ----
def capsule_sprites(src):
    """字の読めない5コマを、同じ大きさの丸い切り抜き（色と透け）にする"""
    s, R = {}, 250
    for n, (cx, cy, r) in CAPS.items():
        im = read(src, n, n)[0]
        k = R / r
        p = cv2.warpAffine(im, np.float32([[k, 0, 270 - cx * k], [0, k, 270 - cy * k]]), (540, 540), flags=cv2.INTER_CUBIC)
        yy, xx = np.mgrid[0:540, 0:540].astype(np.float32)
        a = np.clip(R - np.hypot(xx - 270, yy - 270), 0, 1.5) / 1.5
        s[n] = (np.clip(p, 0, 255), a)
    return s


def recolor(im, tier, spin=0.0):
    """カプセルを段の色にする。明るさはそのまま、色だけを替える（大満足は、もとの金）"""
    if tier == 'r3':
        return im
    lum = np.clip(im @ np.float32([0.114, 0.587, 0.299]) / 255, 0, 1)
    if TINT[tier] is None:
        yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32)
        hue = ((xx * 0.55 + yy) / 540 * 200 + spin) % 180
        v = np.clip(lum * 1.55, 0, 1)
        sat = np.clip(1.25 - lum * 1.1, 0.1, 0.85)
        hsv = np.dstack([hue.astype(np.uint8), (sat * 255).astype(np.uint8), (v * 255).astype(np.uint8)])
        return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR).astype(np.float32)
    c = np.float32(TINT[tier])
    k = np.clip(lum * 1.5, 0, 1)[..., None]
    t = np.clip((lum - 0.62) / 0.38, 0, 1)[..., None] ** 1.5
    return (c * k * (0.35 + 0.65 * k)) * (1 - t) + 255 * t


def paste(img, sp, a, cx, cy, r, rot=0.0, clip=None, shade=1.0):
    k = r / 250
    m = cv2.getRotationMatrix2D((270, 270), rot, k)
    m[0, 2] += cx - 270
    m[1, 2] += cy - 270
    fl = cv2.INTER_AREA if k < 0.8 else cv2.INTER_CUBIC
    s = cv2.warpAffine(sp, m, (W, H), flags=fl)
    q = cv2.warpAffine(a, m, (W, H), flags=fl)
    if clip is not None:
        q = q * clip
    q = np.clip(q, 0, 1)[..., None]
    return img * (1 - q) + np.clip(s, 0, 255) * shade * q


# ---- 光 ----
def tint_of(tier, x=0.0):
    if TINT[tier] is not None:
        return np.float32(TINT[tier])
    return cv2.cvtColor(np.uint8([[[int(x * 180) % 180, 150, 255]]]), cv2.COLOR_HSV2BGR)[0, 0].astype(np.float32)


YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def glow(img, cx, cy, r, c, k):
    d = np.exp(-((XX - cx) ** 2 + (YY - cy) ** 2) / (2 * r * r))[..., None]
    return img + d * np.float32(c) * k


def rays(img, cx, cy, tier, k, rot, n=16):
    """中心から外へのびる光の筋。段の色（虹は、筋ごとに色が違う）"""
    if k <= 0:
        return img
    ang = np.arctan2(YY - cy, XX - cx) + rot
    d = np.hypot(XX - cx, YY - cy)
    q = (ang / (2 * np.pi) * n) % n
    w = np.clip(1 - np.abs((q % 1) - 0.5) * 3.4, 0, 1) * (0.55 + 0.45 * np.sin(np.floor(q) * 2.4 + 1))
    f = (w * np.exp(-d / (180 + 520 * k)))[..., None]
    if TINT[tier] is None:
        hsv = np.dstack([(q / n * 180).astype(np.uint8), np.full((H, W), 130, np.uint8), np.full((H, W), 255, np.uint8)])
        c = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR).astype(np.float32)
    else:
        c = np.float32(TINT[tier])
    return img + f * c * k * 1.5


class Sparks:
    """金の火花（Clip 8 の火の粉に合わせる）"""

    def __init__(self):
        self.p = []

    def burst(self, n, cx, cy, sp, c):
        for _ in range(n):
            a, v = rng.uniform(0, 2 * np.pi), sp * rng.uniform(0.25, 1)
            self.p.append([cx, cy, np.cos(a) * v, np.sin(a) * v - sp * 0.2, 0, rng.uniform(8, 18), c, rng.uniform(1, 3)])

    def step(self, img):
        lay = np.zeros((H, W, 3), np.float32)
        for q in self.p:
            q[0] += q[2]; q[1] += q[3]; q[2] *= 0.93; q[3] = q[3] * 0.93 + 0.7; q[4] += 1
            k = max(0, 1 - q[4] / q[5])
            cv2.line(lay, (int(q[0]), int(q[1])), (int(q[0] - q[2] * 0.7), int(q[1] - q[3] * 0.7)), tuple(float(x) * k for x in q[6]), max(1, int(q[7])), cv2.LINE_AA)
        self.p = [q for q in self.p if q[4] < q[5]]
        return img + lay + cv2.GaussianBlur(lay, (0, 0), 5) * 0.9


# ---- カプセルが開く ----
def open_capsule(img, sprites, tier, cx, cy, r, k, spin, ray=(0.3, 1.5, 0.0, 16)):
    """継ぎ目から光って、上下に開く。k：0〜1。ray：光の筋の、はじめの強さ・足す強さ・はじめの向き・本数"""
    im, a = sprites[108]
    im = recolor(im, tier, spin)
    xx = np.arange(540, dtype=np.float32)
    edge = 270 + 250 * (0.27 - 0.17 * ((xx - 270) / 250) ** 2)       # 帯の下のふち
    yy = np.arange(540, dtype=np.float32)[:, None]
    top = np.clip(edge - yy, 0, 1.5) / 1.5
    gap = out(k) * r * 1.35
    c = tint_of(tier, spin / 180)
    img = rays(img, cx, cy + r * 0.2 * (1 - k), tier, ray[0] + ray[1] * k, ray[2] + k * 0.35, ray[3])
    img = glow(img, cx, cy, r * (0.75 + 1.7 * k), c * 0.5 + 128, 0.6 + 2.2 * k)
    img = paste(img, im, a * top, cx, cy - gap * 0.62, r * (1 + 0.25 * k), 7 * k)
    img = paste(img, im, a * (1 - top), cx, cy + gap * 0.62, r * (1 + 0.25 * k), -5 * k)
    # すき間からもれる光
    d = np.exp(-((XX - cx) / (r * (0.9 + 1.6 * k))) ** 2 - ((YY - cy - r * 0.2 * (1 - k)) / (10 + gap * 0.62)) ** 2)[..., None]
    return img + d * 330


def finish_light(img, k):
    k = float(np.clip(k, 0, 1))
    return img * (1 - k) + LIGHT * k


# ---- 寄りの場面 ----
def close_up(last, pose, ref, sprites, tier):
    """機械の場面の最後のコマ last から、切らずに寄っていく"""
    s0, a0, x0, y0 = pose
    A = np.eye(3)
    A[:2] = cv2.getRotationMatrix2D((627, 1041), -a0, s0)
    A[0, 2] += x0 - 627
    A[1, 2] += y0 - 1041
    base = np.zeros((1254, 1254), np.float32)       # 機械の下の段だけ（窓と、うしろの光は動画のまま）
    base[PANEL_TOP:1108, 286:968] = 1
    base[1108:1176, 279:975] = 1
    fy = np.clip((np.arange(1254) - PANEL_TOP) / 26, 0, 1).astype(np.float32)[:, None]
    base = cv2.GaussianBlur(base, (0, 0), 1.2) * fy
    spk, frames = Sparks(), []
    c0 = np.linalg.inv(A) @ [W / 2, H / 2, 1]       # はじめに画面のまん中へ映っている、絵の場所
    cam0, cam1, cam2, cam3 = (s0, c0[0], c0[1], a0), (2.0, 625, 945, 0), (2.72, 627, 1052, 0), (2.95, 627, 1050, 0)

    def cam(t):
        def mix(p, q, k):
            z = np.exp(np.log(p[0]) * (1 - k) + np.log(q[0]) * k)
            return (z, *(p[i] * (1 - k) + q[i] * k for i in (1, 2, 3)))
        if t < T_MOVE - 1:
            return mix(cam0, cam1, ease((t - T_PUSH) / 8))
        if t < T_ROLL:
            return mix(cam1, cam2, ease((t - T_MOVE + 1) / 7))
        return mix(cam2, cam3, ease((t - T_ROLL) / (T_END - T_ROLL)))

    def mat(t, sx=0.0, sy=0.0):
        z, cx, cy, rot = cam(t)
        m = np.eye(3)
        m[:2] = cv2.getRotationMatrix2D((cx, cy), -rot, z)
        m[0, 2] += W / 2 - cx + sx
        m[1, 2] += H / 2 - cy + sy
        return m

    def knob(t):                                    # 半回転。2度、カチッと止まりながら回る
        k = np.clip((t - T_KNOB) / 9, 0, 1)
        return 180 * (0.5 * ease(k / 0.42) + 0.5 * ease((k - 0.52) / 0.48))

    c, pw = tint_of(tier), POWER[tier]
    nray = {'r1': 12, 'r2': 16}.get(tier, 22)
    for t in range(T_END):
        shake = 5 * np.exp(-max(0, t - T_KNOB - 8) / 2.0) if t >= T_KNOB + 8 else 0
        if t >= T_DROP + 4:
            shake = max(shake, 7 * np.exp(-(t - T_DROP - 4) / 1.6))
        if T_HOLD <= t < T_OPEN:
            shake = 1.5 + 6 * (t - T_HOLD) / (T_OPEN - T_HOLD)
        sx, sy = np.sin(t * 2.6) * shake, np.cos(t * 3.4) * shake
        r2 = ref.copy()
        kr = knob(t)
        if kr > 0:
            kx, ky, kq = KNOB
            m = cv2.getRotationMatrix2D((kx, ky), -kr, 1)
            rt = cv2.warpAffine(ref, m, (1254, 1254), flags=cv2.INTER_CUBIC)
            y, x = np.mgrid[0:1254, 0:1254].astype(np.float32)
            q = np.clip(kq - np.hypot(x - kx, y - ky), 0, 2)[..., None] / 2
            r2 = r2 * (1 - q) + rt * q
        acc = np.zeros((H, W, 3), np.float32)
        subs = 16 if t < 9 else 10 if T_MOVE - 1 <= t < T_MOVE + 6 else 1
        for j in range(subs):                       # カメラが動いている間は、流れるようにぶらす
            m = mat(t + (j / subs - 0.5) * 0.9 if subs > 1 else t, sx, sy)
            v = warp(last, (m @ np.linalg.inv(A))[:2])
            q = np.clip(warp(base, m[:2], cv2.BORDER_CONSTANT), 0, 1)[..., None] * np.clip((t + 1) / 3, 0, 1)
            acc += v * (1 - q) + np.clip(warp(r2, m[:2]), 0, 255) * q
        img = acc / subs
        m = mat(t, sx, sy)
        z = m[0, 0]
        def at(px, py):
            return (m @ [px, py, 1])[:2]
        mx, my = at(629, 1060)
        dark = ease((t - 5) / 8)                    # まわりを少し落として、取り出し口へ目を寄せる
        if dark > 0:
            v = np.exp(-(((XX - mx) / 620) ** 2 + ((YY - my) / 420) ** 2))[..., None]
            img = img * (1 - dark * 0.34 * (1 - v))
            # 機械の場面の、金の放射の光を、画面のふちに残す（2コマごとに筋が変わる）
            q = ((np.arctan2(YY - my, XX - mx) / (2 * np.pi) + 0.5) * 90).astype(np.int32) % 90
            n = np.random.default_rng(100 + t // 2).uniform(0, 1, 90).astype(np.float32) ** 3
            e = np.clip((np.hypot((XX - mx) / 760, (YY - my) / 520) - 0.55) / 0.5, 0, 1) ** 1.5
            lay = cv2.GaussianBlur(n[q] * e, (0, 0), 2.5)[..., None]
            img = img + lay * np.float32([60, 165, 255]) * 0.85 * dark
        if t >= 6:
            spk.p.append([rng.uniform(80, W - 80), rng.uniform(H * 0.5, H), rng.uniform(-1.5, 1.5), rng.uniform(-9, -4), 0, rng.uniform(10, 20), (70, 170, 255), rng.uniform(1, 3)])
        # つまみが回りきると、口の中が段の色に光りだす
        lit = ease((t - T_KNOB - 6) / 9)
        box = np.zeros((H, W), np.float32)
        (x1, y1), (x2, y2) = at(MOUTH[0], MOUTH[1]), at(MOUTH[2], MOUTH[3])
        cut = 21 * z                                # 口の上の、段々に欠けた角
        poly = np.int32([[x1, y1 + cut], [x1 + cut, y1], [x2 - cut, y1], [x2, y1 + cut], [x2, y2], [x1, y2]])
        cv2.fillPoly(box, [poly], 1.0, cv2.LINE_AA)
        if lit > 0:
            img = img + glow(np.zeros_like(img), mx, y1 + 20 * z, 58 * z, c, 0.42 * lit) * box[..., None]
            img = glow(img, mx, my, 120 * z, c, 0.16 * lit)
        if t == T_KNOB + 4 or t == T_KNOB + 9:
            kx, ky = at(KNOB[0], KNOB[1])
            spk.burst(16, kx, ky, 26, (120, 210, 255))
        # カプセル：落ちて、はずんで、手前へ転がり出る
        if t >= T_DROP:
            r = 50 * z
            floor = y2 - 6 * z
            if t < T_ROLL:
                q = t - T_DROP
                if q <= 4:
                    cy = y1 - r + (floor - r - y1 + r) * (q / 4) ** 2
                else:
                    cy = floor - r - 34 * z / 2.72 * 4 * ((q - 4) / 5) * (1 - (q - 4) / 5)
                cx, n, clip, shade, rot = mx, SPIN[min(q, 7)], box, 0.62 + 0.05 * q, 5 - q
                sh = float(np.clip(1 - (floor - r - cy) / (90 * z), 0, 1))
            else:
                k = ease((t - T_ROLL) / (T_HOLD - T_ROLL))
                r0, cy0 = r, floor - r
                r = r0 * (1 - k) + 232 * k
                cx, cy = mx * (1 - k) + W / 2 * k + sx * k, cy0 * (1 - k) + 338 * k - np.sin(k * np.pi) * 26 + sy * k
                n, clip, shade, rot, sh = (SPIN[(t - T_ROLL) % 10] if t < T_HOLD - 1 else 108), None, 0.98 + 0.02 * k, 0, 1 - k
            if sh > 0.05:
                e = np.exp(-(((XX - cx) / (r * 1.0)) ** 2 + ((YY - floor - 2 * z) / (r * 0.2)) ** 2) * 1.6)[..., None] * 0.75 * sh
                img = img * (1 - e * (box[..., None] if clip is not None else 1))
            if t == T_DROP + 4:
                spk.burst(int(20 * pw), cx, floor, 20 * pw ** 0.5, tuple(float(x) for x in c))
            if t < T_OPEN:
                if t >= T_ROLL:
                    k = (t - T_ROLL) / (T_OPEN - T_ROLL)
                    img = rays(img, cx, cy, tier, 0.75 * pw * ease(k), t * 0.03, nray)
                    img = glow(img, cx, cy, r * 1.25, c, 0.5 * pw ** 0.5 * k)
                    if pw > 1:                  # 大満足：カプセルのふちから、火花が外へふき出しつづける
                        for a in rng.uniform(0, 2 * np.pi, 8):
                            v = rng.uniform(14, 40)
                            spk.p.append([cx + np.cos(a) * r * 1.02, cy + np.sin(a) * r * 1.02, np.cos(a) * v, np.sin(a) * v, 0, rng.uniform(8, 16), tuple(float(x) for x in (c * 0.7 + 70)), rng.uniform(2, 4)])
                img = paste(img, recolor(sprites[n][0], tier, t * 6), sprites[n][1], cx, cy, r, rot, clip, shade)
                if t >= T_HOLD:                     # 継ぎ目から光がもれてくる
                    k = (t - T_HOLD + 1) / (T_OPEN - T_HOLD)
                    d = np.exp(-((XX - cx) / (r * (0.35 + 0.75 * k))) ** 2 - ((YY - cy - r * 0.2) / (4 + 13 * k)) ** 2)[..., None]
                    img = img + d * (c * 0.4 + 200) * k
            else:
                k = (t - T_OPEN + 1) / (T_END - T_OPEN)
                if t == T_OPEN:
                    spk.burst(int(70 * pw), cx, cy, 60, tuple(float(x) for x in (c * 0.5 + 120)))
                img = open_capsule(img, sprites, tier, cx, cy, r, k, t * 6, (0.75 * pw, 1.1, T_OPEN * 0.03, nray))
                img = finish_light(spk.step(img), (k - 0.35) / 0.65)
                frames.append(img)
                continue
        frames.append(spk.step(img))
    return frames


# ---- 極満足：あふれたカプセルの奥から、虹のカプセルが1個、飛んでくる ----
T4_FLY, T4_OPEN, T4_END = 11, 17, 23


def fly_out(tail, sprites, tier):
    """tail：Clip 10 の続きのコマ（動いたまま、うしろに使う）"""
    spk, frames = Sparks(), []
    for t in range(T4_END):
        z = 1 + 0.35 * ease(t / T4_END)
        m = np.float32([[z, 0, W / 2 * (1 - z)], [0, z, 300 * (1 - z)]])
        img = warp(tail[min(t, len(tail) - 1)], m)
        img = img * (1 - 0.4 * ease(t / 8))
        k = np.clip((t + 1) / T4_FLY, 0, 1) ** 2.1  # 奥から、だんだん速く
        shake = 0 if t < T4_FLY else 2 + (t - T4_FLY)
        r = 14 + 218 * k
        cx, cy = W / 2 + np.sin(t * 2.6) * shake, 372 * (1 - k) + 338 * k - np.sin(k * np.pi) * 120 + np.cos(t * 3.4) * shake
        c = tint_of(tier, t / 14)
        if t < T4_OPEN:
            img = rays(img, cx, cy, tier, 0.35 + 0.6 * k, t * 0.05)
            img = glow(img, cx, cy, r * 1.3, c * 0.5 + 128, 0.5)
            n = SPIN[t % 10] if t < T4_FLY - 1 else 108
            img = paste(img, recolor(sprites[n][0], tier, t * 9), sprites[n][1], cx, cy, r, 0)
            if t >= T4_FLY:
                q = (t - T4_FLY + 1) / (T4_OPEN - T4_FLY)
                d = np.exp(-((XX - cx) / (r * (0.35 + 0.75 * q))) ** 2 - ((YY - cy - r * 0.2) / (4 + 13 * q)) ** 2)[..., None]
                img = img + d * (c * 0.4 + 200) * q
            frames.append(spk.step(img))
        else:
            q = (t - T4_OPEN + 1) / (T4_END - T4_OPEN)
            if t == T4_OPEN:
                for i in range(6):
                    spk.burst(16, cx, cy, 64, tuple(float(x) for x in tint_of(tier, i / 6)))
            img = open_capsule(img, sprites, tier, cx, cy, r, q, t * 9)
            frames.append(finish_light(spk.step(img), (q - 0.35) / 0.65))
    return frames


# ---- 書き出し ----
def write(name, frames, audio):
    """audio：[(ファイル, はじめの秒, 長さ, dB, 消えはじめ), …] を順につなぐ。最後のコマは 0.46 秒のばす（景品が出たあと、音が消えていく間）"""
    n = len(frames)
    dur = n / FPS + 11 / FPS
    cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-']
    fl = []
    for i, (f, a, d, db, fade) in enumerate(audio):
        cmd += ['-i', f]
        fl.append(f'[{i + 1}:a]atrim={a:.4f}:{a + d:.4f},asetpts=PTS-STARTPTS,volume={db}dB,afade=t=in:d=0.015,afade=t=out:st={fade:.4f}:d={d - fade:.4f}[a{i}]')
    fl.append(''.join(f'[a{i}]' for i in range(len(audio))) + f'concat=n={len(audio)}:v=0:a=1,apad,atrim=0:{dur:.4f}[a]')
    cmd += ['-filter_complex', ';'.join(fl), '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', '-map_metadata', '-1', os.path.join(OUT, f'gacha-{name}.mp4')]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in frames + [frames[-1]] * 11:
        p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
    p.stdin.close()
    assert p.wait() == 0
    return n / FPS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('machine'); ap.add_argument('--only', default='')
    o = ap.parse_args()
    c1, c8, c10 = (os.path.join(o.src, f) for f in ('Clip 1 (5).mp4', 'Clip 8.mp4', 'Clip 10.mp4'))
    ref = cv2.imdecode(np.fromfile(o.machine, np.uint8), cv2.IMREAD_COLOR).astype(np.float32)
    assert ref.shape[:2] == (1254, 1254), ref.shape
    sp = capsule_sprites(c1)
    sec = lambda n: round(n / FPS, 3)
    # Clip 8：2〜24 窓が金／25〜58 虹色のきらめき／59〜76 白い光／77〜82 画面いっぱいの白。83 からは人物の登場なので使わない
    for name, end in (('r1', 22), ('r2', 56), ('r3', 76)):
        if o.only and o.only != name:
            continue
        head = read(c8, 2, end)
        fr = head + close_up(head[-1], POSE[end], ref, sp, name)
        n = len(head)
        # もとの音（チャイム → うなり）は、機械の場面の続きとして敷いて、カプセルが落ちるまでに消す。3.4秒より先は使わない
        d = min(3.4 - 2 / FPS, (n + T_DROP + 6) / FPS)
        at = write(name, fr, [(c8, 2 / FPS, d, 0, max(n / FPS, d - 0.7))])
        cues = [[sec(n + T_KNOB), 'gacha_knob'], [sec(n + T_DROP + 4), 'gacha_drop'], [sec(n + T_HOLD), 'gacha_crack']]
        print(name, 'at', round(at, 3), 'cues', cues, 'hot', [sec(57), sec(n)] if name == 'r3' else '')
    if not o.only or o.only == 'r4':
        head, mid = read(c8, 2, 82), read(c10, 0, 96)
        k = 84                                      # あふれて、手前まで来た所から、虹のカプセルが飛んでくる（うしろは、もとの動画が動いたまま）
        fr = head + mid[:k] + fly_out(mid[k:], sp, 'r4')
        n = len(head) + k
        at = write('r4', fr, [(c8, 2 / FPS, len(head) / FPS, 0, len(head) / FPS - 0.04), (c10, 0, 97 / FPS, 3, 97 / FPS - 0.4)])
        print('r4', 'at', round(at, 3), 'cues', [[sec(n + 1), 'gacha_fly'], [sec(n + T4_FLY), 'gacha_crack']], 'hot', [sec(57), sec(80)])


if __name__ == '__main__':
    main()
