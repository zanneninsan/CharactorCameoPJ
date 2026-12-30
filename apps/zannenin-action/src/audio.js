// 音まわりのモジュール（効果音とBGM）
// 外部ライブラリなし。WebAudio API だけで効果音とBGMをプログラム合成する。
// 音声ファイルが registerFile で登録されていれば、合成より先にそちらを鳴らす。
//
// 使い方：
//   import { audio } from './audio.js';
//   window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
//   audio.sfx('jump');  audio.bgm('shimokita');
//
// 注意：AudioContext へ触るのは unlock() の中（とその後）だけ。node で import しても例外を出さない。

import { retry, QUICK } from './retry.js';
import { trouble } from './trouble.js';

const STORE_KEY = 'zanact.audio';
const SFX_GAP = 0.03; // 同名SFXの連打を間引く間隔（秒）
const LOOKAHEAD = 0.1; // BGMの先読み（秒）
const TICK_MS = 25; // BGMスケジューラの呼び出し間隔（ミリ秒）
const XFADE = 0.4; // BGMのクロスフェード時間（秒）

// ---------------------------------------------------------------------------
// 内部状態
// ---------------------------------------------------------------------------
const st = {
  ctx: null,
  master: null,
  comp: null,
  sfxBus: null,
  bgmBus: null,
  duckGain: null,
  noiseBuf: null,
  vol: { master: 0.8, bgm: 0.6, sfx: 0.8, voice: 0.8 }, // voice：キャラの声（2026-12-25 に効果音から分けた）
  files: { sfx: new Map(), bgm: new Map(), voice: new Map() }, // name -> { url, buffer, loading }
  voiceBus: null,
  voices: new Set(), // 鳴っている声と、鳴る予定の声 { src, g }（遅らせて鳴らす声があるので、1つとは限らない）
  voiceGate: { until: 0, pri: 0, last: new Map() }, // 声の重なりの決まり（voiceGate を参照）
  lastSfx: new Map(), // name -> 最後に鳴らした ctx.currentTime
  wantBgm: null, // 鳴らしたい曲名（unlock 前の予約もここ）
  player: null, // 再生中のBGMプレイヤー
  visHooked: false,
  hiddenSuspended: false,
  rec: null, // 撮影用：効果音の記録先（audio.record を参照）
};
// 音量の初期値（撮影用の音の組み立ては、遊ぶ人の設定でなく、この値で行う）
const DEFAULT_VOL = { master: 0.8, sfx: 0.8 };

// ---------------------------------------------------------------------------
// 小物
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clampF = (f) => clamp(finite(f, 440), 20, 20000); // 周波数は可聴域に収める
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 起動時に音量設定を読む（localStorage が無い環境では何もしない）
(function loadVolume() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const v = JSON.parse(raw);
    for (const k of ['master', 'bgm', 'sfx', 'voice']) {
      if (v && typeof v[k] === 'number' && Number.isFinite(v[k])) st.vol[k] = clamp(v[k], 0, 1);
    }
    // 声の大きさを持っていない記録（分ける前）：それまでどおり、効果音と同じ大きさで始める
    if (v && typeof v.voice !== 'number') st.vol.voice = st.vol.sfx;
  } catch (_) { /* 壊れた値は無視して既定値のまま */ }
})();

function saveVolume() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORE_KEY, JSON.stringify(st.vol));
  } catch (_) { /* 保存できなくても動作は続ける */ }
}

function applyVolume() {
  if (!st.ctx) return;
  const t = st.ctx.currentTime;
  st.master.gain.setTargetAtTime(st.vol.master, t, 0.02);
  st.bgmBus.gain.setTargetAtTime(st.vol.bgm, t, 0.02);
  st.sfxBus.gain.setTargetAtTime(st.vol.sfx, t, 0.02);
  st.voiceBus.gain.setTargetAtTime(st.vol.voice, t, 0.02);
}

// 鳴り終わったノードを切り離す（溜まり続けないように）
function autoDisconnect(src, ...nodes) {
  src.onended = () => {
    try { src.disconnect(); } catch (_) { /* 既に切れていてもよい */ }
    for (const n of nodes) { try { n.disconnect(); } catch (_) { /* 同上 */ } }
  };
}

// 2秒分のホワイトノイズ（全体で1つだけ作って使い回す）
function getNoise() {
  if (st.noiseBuf) return st.noiseBuf;
  const len = Math.floor(st.ctx.sampleRate * 2);
  const buf = st.ctx.createBuffer(1, len, st.ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  st.noiseBuf = buf;
  return buf;
}

// ---------------------------------------------------------------------------
// 発音の基本部品
// すべて「開始時刻 T・長さ D」で鳴らし、必ず stop(T + D + 余白) を予約する。
// ---------------------------------------------------------------------------

// 音量エンベロープ：0 → peak（a秒）→ ほぼ0（Dの終わり）。指数ランプは正の値だけを渡す。
function envelope(param, T, D, peak, a) {
  const p = Math.max(0.0001, finite(peak, 0.0001));
  const A = clamp(finite(a, 0.005), 0.001, D * 0.5);
  param.setValueAtTime(0.0001, T);
  param.linearRampToValueAtTime(p, T + A);
  param.exponentialRampToValueAtTime(0.0001, T + D);
}

// オシレーター1音。f1 を渡すと f0 → f1 へ指数的に滑らせる。
function oscNote(out, type, T, D, f0, f1, vol, a, cutoff) {
  const ctx = st.ctx;
  D = Math.max(0.01, finite(D, 0.1));
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(clampF(f0), T);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(clampF(f1), T + D);
  envelope(g.gain, T, D, vol, a);
  let filt = null;
  if (cutoff) {
    filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(clampF(cutoff), T);
    filt.Q.value = 0.8;
    o.connect(filt); filt.connect(g);
  } else {
    o.connect(g);
  }
  g.connect(out);
  o.start(T);
  o.stop(T + D + 0.02);
  autoDisconnect(o, g, ...(filt ? [filt] : []));
}

// フィルタを通したノイズ1発。ftype: 'lowpass' | 'highpass' | 'bandpass'
function noiseNote(out, ftype, T, D, f0, f1, q, vol, a) {
  const ctx = st.ctx;
  D = Math.max(0.01, finite(D, 0.1));
  const s = ctx.createBufferSource();
  s.buffer = getNoise();
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = ftype;
  f.frequency.setValueAtTime(clampF(f0), T);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(clampF(f1), T + D);
  f.Q.value = clamp(finite(q, 1), 0.0001, 30);
  const g = ctx.createGain();
  envelope(g.gain, T, D, vol, a);
  s.connect(f); f.connect(g); g.connect(out);
  s.start(T, Math.random() * 1.5);
  s.stop(T + D + 0.02);
  autoDisconnect(s, f, g);
}

// ---------------------------------------------------------------------------
// 効果音（合成）
// 各関数は k（下の makeKit）を受け取り、k.t(開始秒) / k.tone / k.noise で組み立てる。
// rate は音程と長さの両方に効く（rate=2 で高く短く）。
// ---------------------------------------------------------------------------
function makeKit(out, t0, rate) {
  const r = rate;
  return {
    // tone(波形, 開始ずれ, 長さ, 開始周波数, 終了周波数, 音量, アタック, ローパス)
    tone(type, st0, dur, f0, f1, vol, a = 0.004, cutoff = 0) {
      oscNote(out, type, t0 + st0 / r, dur / r, f0 * r, f1 ? f1 * r : 0, vol, a / r, cutoff ? cutoff * r : 0);
    },
    // noise(フィルタ種別, 開始ずれ, 長さ, 開始周波数, 終了周波数, Q, 音量, アタック)
    noise(ftype, st0, dur, f0, f1, q, vol, a = 0.002) {
      noiseNote(out, ftype, t0 + st0 / r, dur / r, f0 * r, f1 ? f1 * r : 0, q, vol, a / r);
    },
    // 音符の並び（[周波数, 開始ずれ, 長さ] の配列）
    seq(type, notes, vol, cutoff = 0) {
      for (const [f, s0, d] of notes) this.tone(type, s0, d, f, 0, vol, 0.004, cutoff);
    },
  };
}

const SFX = {
  jump(k) {
    k.tone('square', 0, 0.12, 300, 700, 0.18, 0.003, 3000);
    k.tone('sine', 0, 0.1, 600, 1200, 0.15);
  },
  doublejump(k) {
    k.tone('square', 0, 0.1, 500, 1100, 0.16, 0.003, 4000);
    k.tone('triangle', 0.05, 0.1, 900, 1800, 0.18);
    k.noise('highpass', 0, 0.08, 4000, 0, 0.7, 0.1);
  },
  land(k) {
    k.noise('lowpass', 0, 0.08, 900, 200, 1, 0.45);
    k.tone('sine', 0, 0.08, 120, 60, 0.4);
  },
  dash(k) {
    k.noise('bandpass', 0, 0.18, 1200, 4000, 1.5, 0.45, 0.01);
    k.tone('sawtooth', 0, 0.12, 200, 120, 0.08, 0.004, 1200);
  },
  // 素手の払い：帯域ノイズを上へ掃く風切り音。3は低く長く重い
  swing1(k) {
    k.noise('bandpass', 0, 0.12, 900, 3000, 2, 0.5, 0.02);
  },
  swing2(k) {
    k.noise('bandpass', 0, 0.13, 1200, 3800, 2, 0.5, 0.02);
    k.noise('highpass', 0.04, 0.06, 3500, 0, 0.7, 0.15);
  },
  swing3(k) {
    k.noise('bandpass', 0, 0.22, 450, 2500, 1.5, 0.65, 0.04);
    k.tone('sine', 0, 0.2, 160, 80, 0.22, 0.03);
  },
  hit1(k) {
    k.noise('bandpass', 0, 0.06, 2500, 800, 1, 0.7);
    k.tone('square', 0, 0.06, 300, 120, 0.25, 0.002, 2500);
  },
  hit2(k) {
    k.noise('bandpass', 0, 0.07, 3200, 1000, 1, 0.7);
    k.tone('square', 0, 0.07, 380, 150, 0.25, 0.002, 2500);
    k.tone('sine', 0, 0.08, 180, 90, 0.4);
  },
  hit_heavy(k) {
    k.tone('sine', 0, 0.3, 140, 40, 1.0, 0.002);
    k.noise('lowpass', 0, 0.25, 3000, 300, 0.7, 0.8);
    k.tone('square', 0, 0.12, 90, 50, 0.25, 0.002, 800);
  },
  shot(k) {
    k.tone('square', 0, 0.1, 1400, 500, 0.15, 0.002, 5000);
    k.tone('sine', 0, 0.08, 2200, 900, 0.2);
    k.noise('highpass', 0, 0.04, 6000, 0, 0.7, 0.1);
  },
  // ぷちゅっ：上がる「ぷ」と下がる「ちゅ」
  tarako(k) {
    k.tone('sine', 0, 0.05, 300, 1200, 0.5);
    k.tone('sine', 0.05, 0.07, 1400, 600, 0.4);
    k.noise('bandpass', 0.04, 0.04, 3000, 0, 4, 0.25);
  },
  explode(k) {
    k.noise('lowpass', 0, 0.8, 3000, 100, 0.7, 1.0, 0.003);
    k.tone('sine', 0, 0.6, 100, 30, 0.9, 0.003);
    k.noise('bandpass', 0, 0.3, 600, 0, 1, 0.4);
  },
  // ぽふっ：柔らかい破裂
  enemy_die(k) {
    k.noise('bandpass', 0, 0.2, 1500, 400, 1, 0.5, 0.005);
    k.tone('sine', 0, 0.12, 500, 180, 0.4);
  },
  hurt(k) {
    k.tone('square', 0, 0.25, 600, 150, 0.22, 0.002, 3000);
    k.tone('sawtooth', 0, 0.25, 450, 110, 0.14, 0.002, 2000);
    k.noise('bandpass', 0, 0.1, 1500, 0, 1, 0.3);
  },
  coin(k) {
    k.tone('square', 0, 0.07, 988, 0, 0.16, 0.002, 6000);
    k.tone('square', 0.07, 0.25, 1319, 0, 0.16, 0.002, 6000);
  },
  pickup(k) {
    k.tone('triangle', 0, 0.08, 600, 900, 0.3);
    k.tone('triangle', 0.07, 0.1, 900, 1400, 0.3);
  },
  heal(k) {
    k.seq('triangle', [[523, 0, 0.14], [659, 0.06, 0.14], [784, 0.12, 0.14], [1047, 0.18, 0.3]], 0.25);
    k.tone('sine', 0.1, 0.4, 2093, 2637, 0.06, 0.05);
  },
  levelup(k) {
    const n = [523, 659, 784, 1047, 1319, 1568];
    k.seq('square', n.map((f, i) => [f, i * 0.07, i === n.length - 1 ? 0.45 : 0.14]), 0.14, 5000);
    k.tone('triangle', 0, 0.8, 262, 0, 0.12, 0.01);
  },
  // キラーン：短い上昇のあと高い音が長く減衰
  gauge_full(k) {
    k.tone('sine', 0, 0.05, 2000, 3000, 0.25);
    k.tone('triangle', 0.05, 0.6, 3136, 0, 0.25, 0.002);
    k.tone('sine', 0.08, 0.5, 4186, 0, 0.12, 0.002);
  },
  // ゲージが1本たまった（満タンより軽い、上がる2音）
  gauge_one(k) {
    k.tone('sine', 0, 0.05, 1320, 1980, 0.2);
    k.tone('triangle', 0.05, 0.32, 2093, 0, 0.2, 0.002);
  },
  // 体力が残り少ないときの鼓動（ドッ、ドッ）
  heartbeat(k) {
    k.tone('sine', 0, 0.12, 82, 46, 0.6, 0.004);
    k.tone('sine', 0.17, 0.14, 70, 40, 0.45, 0.004);
    k.noise('lowpass', 0, 0.05, 220, 90, 1, 0.12);
  },
  // ボスが膜を張る（ぬるっと ふくらむ音）
  veil_up(k) {
    k.tone('sine', 0, 0.4, 180, 620, 0.3, 0.02);
    k.tone('triangle', 0.08, 0.42, 360, 1240, 0.16, 0.02);
    k.noise('bandpass', 0, 0.36, 500, 2600, 2.5, 0.22, 0.03);
  },
  // 膜が割れる（ぱりん）
  veil_break(k) {
    k.noise('highpass', 0, 0.22, 3200, 0, 0.8, 0.55);
    k.tone('triangle', 0, 0.2, 2800, 900, 0.22, 0.001);
    k.tone('sine', 0.04, 0.32, 1900, 500, 0.18, 0.001);
    k.tone('sine', 0, 0.16, 140, 60, 0.4);
  },
  // シャキーン＋低いうなり（約1秒）
  special_start(k) {
    k.noise('highpass', 0, 0.35, 2000, 8000, 0.5, 0.45, 0.01);
    k.tone('sawtooth', 0, 0.3, 1200, 2400, 0.08, 0.01, 6000);
    k.tone('triangle', 0.1, 0.75, 2637, 0, 0.25, 0.002);
    k.tone('sine', 0.12, 0.6, 3951, 0, 0.08, 0.002);
    k.tone('triangle', 0, 1.0, 82, 65, 0.4, 0.08);
    k.tone('sawtooth', 0, 1.0, 55, 50, 0.18, 0.1, 300);
  },
  special_hit(k) {
    k.noise('lowpass', 0, 0.7, 6000, 200, 0.7, 0.9, 0.002);
    k.tone('sine', 0, 0.3, 1200, 200, 0.35);
    k.tone('sine', 0, 0.5, 120, 35, 0.9, 0.002);
    k.tone('triangle', 0, 0.4, 2000, 600, 0.2);
  },
  // 超必殺技：約1秒の上昇音から大爆発（全体約1.8秒）
  // ガチャ（src/gacha-scene.js）。step：機械のうしろの光が1段上がる（rate で段ごとに高くする）。open：カプセルが飛び出す。get・big：出た（big は上の2段）。flip：札をめくる。hot：動画の途中で「激熱」の字が出る。
  // knob：つまみが2度カチッと回る。drop：カプセルが落ちて、はずんで、転がる。fly：カプセルが奥から飛んでくる。crack：継ぎ目から光って、開く（0.25秒で開く）
  gacha_step(k) {
    k.tone('sine', 0, 0.5, 110, 82, 0.38, 0.004);
    k.tone('triangle', 0, 0.45, 660, 0, 0.2, 0.004);
    k.tone('sine', 0.02, 0.6, 990, 0, 0.12, 0.006);
    k.noise('bandpass', 0, 0.3, 500, 1600, 2, 0.16, 0.06);
  },
  gacha_open(k) {
    k.noise('lowpass', 0, 0.55, 300, 2600, 0.8, 0.5, 0.12);
    k.tone('sawtooth', 0, 0.5, 90, 180, 0.12, 0.1, 900);
    k.seq('triangle', [[784, 0.16, 0.5], [1047, 0.22, 0.5], [1319, 0.28, 0.5]], 0.14);
  },
  gacha_get(k) {
    k.seq('triangle', [[784, 0, 0.3], [988, 0.07, 0.3], [1175, 0.14, 0.5]], 0.24);
    k.tone('sine', 0.14, 0.6, 2350, 0, 0.08);
  },
  gacha_big(k) {
    k.tone('sine', 0, 0.5, 130, 50, 0.7, 0.003);
    k.seq('triangle', [[523, 0, 0.35], [659, 0.09, 0.35], [784, 0.18, 0.35], [1047, 0.27, 1.1], [1319, 0.3, 1.1], [1568, 0.33, 1.1]], 0.2);
    k.seq('sine', [[2093, 0.45, 0.4], [2637, 0.55, 0.4], [3136, 0.65, 0.7]], 0.09);
    k.noise('highpass', 0.27, 0.9, 5000, 9000, 0.7, 0.1, 0.05);
  },
  gacha_hot(k) {
    k.tone('sine', 0, 0.45, 150, 42, 0.8, 0.002);
    k.noise('lowpass', 0, 0.4, 4200, 240, 0.8, 0.5, 0.002);
    k.noise('highpass', 0.02, 0.5, 3200, 8200, 0.6, 0.14, 0.004);
    k.seq('sawtooth', [[392, 0.02, 0.5], [587, 0.02, 0.5], [784, 0.02, 0.6]], 0.06);
  },
  gacha_knob(k) {
    for (const [t, f] of [[0, 1500], [0.06, 1350], [0.12, 1600], [0.2, 1500], [0.26, 1400]]) k.noise('bandpass', t, 0.035, f, f * 0.7, 3, 0.4, 0.001);
    for (const [t, v] of [[0.15, 0.3], [0.36, 0.55]]) { k.tone('square', t, 0.05, 210, 120, v * 0.3, 0.001, 1400); k.tone('sine', t, 0.14, 160, 62, v, 0.001); k.noise('highpass', t, 0.03, 2600, 1800, 1, v * 0.5, 0.001); }
  },
  gacha_drop(k) {
    for (const [t, v] of [[0, 1], [0.21, 0.45], [0.31, 0.22]]) { k.tone('sine', t, 0.09, 720, 420, 0.3 * v, 0.001); k.tone('triangle', t, 0.05, 1900, 1300, 0.16 * v, 0.001); k.noise('lowpass', t, 0.06, 1800, 500, 1, 0.45 * v, 0.001); }
    k.noise('bandpass', 0.24, 0.36, 260, 700, 1.6, 0.26, 0.12);
  },
  gacha_fly(k) {
    k.noise('bandpass', 0, 0.46, 300, 3200, 1.2, 0.42, 0.3);
    k.tone('sine', 0, 0.45, 220, 880, 0.14, 0.2);
    k.seq('triangle', [[1047, 0.06, 0.3], [1319, 0.14, 0.3], [1568, 0.22, 0.3], [2093, 0.3, 0.4]], 0.09);
  },
  gacha_crack(k) {
    k.noise('highpass', 0, 0.28, 2400, 7800, 0.8, 0.2, 0.2);
    k.tone('sine', 0, 0.27, 330, 990, 0.16, 0.12);
    k.tone('square', 0.24, 0.04, 900, 400, 0.12, 0.001, 3000);
    k.noise('lowpass', 0.24, 0.5, 6500, 500, 0.7, 0.45, 0.004);
    k.tone('sine', 0.24, 0.35, 170, 55, 0.45, 0.002);
  },
  gacha_flip(k) {
    k.noise('bandpass', 0, 0.07, 1800, 3600, 1.5, 0.3, 0.01);
    k.tone('triangle', 0.02, 0.1, 880, 0, 0.16);
  },
  ultimate(k) {
    k.tone('sawtooth', 0, 1.0, 100, 1600, 0.16, 0.3, 4000);
    k.noise('bandpass', 0, 1.0, 400, 5000, 2, 0.3, 0.6);
    k.tone('square', 0, 1.0, 200, 3200, 0.06, 0.5, 6000);
    k.noise('lowpass', 1.0, 0.8, 5000, 80, 0.7, 1.0, 0.003);
    k.tone('sine', 1.0, 0.8, 120, 28, 1.0, 0.003);
    k.tone('sine', 1.0, 0.7, 60, 40, 0.6, 0.003);
    k.tone('triangle', 1.0, 0.5, 2400, 500, 0.15);
  },
  break_block(k) {
    k.noise('bandpass', 0, 0.15, 1800, 600, 1.5, 0.7);
    k.tone('square', 0, 0.1, 220, 90, 0.25, 0.002, 1500);
    k.noise('highpass', 0.05, 0.1, 3000, 0, 0.7, 0.3);
    k.noise('bandpass', 0.08, 0.08, 2500, 0, 3, 0.25);
    k.noise('bandpass', 0.14, 0.07, 3500, 0, 3, 0.2);
  },
  // 鐘：非整数倍の倍音を重ねる
  checkpoint(k) {
    k.tone('sine', 0, 1.2, 880, 0, 0.3, 0.002);
    k.tone('sine', 0, 0.6, 880 * 2.76, 0, 0.1, 0.002);
    k.tone('sine', 0, 0.3, 880 * 5.4, 0, 0.05, 0.002);
    k.tone('sine', 0, 1.0, 1320, 0, 0.08, 0.002);
    k.tone('sine', 0, 1.1, 440, 0, 0.12, 0.002);
  },
  goal(k) {
    k.seq('square', [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.5]], 0.15, 5000);
    k.seq('triangle', [[392, 0, 0.1], [523, 0.1, 0.1], [659, 0.2, 0.1], [784, 0.3, 0.5]], 0.15);
    k.tone('triangle', 0.3, 0.5, 131, 0, 0.25);
  },
  ui_move(k) {
    k.tone('square', 0, 0.04, 880, 0, 0.12, 0.002, 4000);
  },
  ui_ok(k) {
    k.tone('square', 0, 0.06, 988, 0, 0.14, 0.002, 5000);
    k.tone('square', 0.06, 0.1, 1319, 0, 0.14, 0.002, 5000);
  },
  ui_cancel(k) {
    k.tone('square', 0, 0.1, 660, 440, 0.14, 0.002, 4000);
  },
  // 低いうなり声：ずらした2本のノコギリ波と低域ノイズ
  boss_roar(k) {
    k.tone('sawtooth', 0, 1.0, 90, 60, 0.3, 0.08, 700);
    k.tone('sawtooth', 0, 1.0, 93, 58, 0.25, 0.08, 700);
    k.noise('lowpass', 0, 1.0, 600, 200, 2, 0.5, 0.1);
    k.tone('sine', 0, 1.0, 45, 40, 0.5, 0.1);
  },
  // ぬちゃっ
  slime(k) {
    k.tone('sine', 0, 0.08, 200, 600, 0.4);
    k.tone('sine', 0.07, 0.12, 500, 150, 0.4);
    k.noise('lowpass', 0, 0.15, 1200, 400, 3, 0.3);
  },
  // 墨を吐く、ぶしゅっ
  ink(k) {
    k.noise('bandpass', 0, 0.3, 800, 2500, 1, 0.6, 0.01);
    k.tone('sine', 0, 0.15, 180, 100, 0.4);
  },
  // カキン：金属的な高い倍音
  guard(k) {
    k.tone('square', 0, 0.15, 2400, 0, 0.12, 0.001, 8000);
    k.tone('triangle', 0, 0.2, 3600, 0, 0.2, 0.001);
    k.tone('sine', 0, 0.25, 1800, 0, 0.15, 0.001);
    k.noise('highpass', 0, 0.03, 5000, 0, 0.7, 0.4);
  },
  // 残機が減った（まだ続けられる）
  miss(k) {
    k.seq('square', [[392, 0, 0.12], [294, 0.13, 0.3]], 0.13, 2600);
    k.tone('triangle', 0, 0.4, 147, 98, 0.2);
  },
  // ゲームオーバーの画面で、見出しが押される音
  over_stamp(k) {
    k.tone('sine', 0, 0.7, 110, 46, 0.5, 0.002);
    k.noise('lowpass', 0, 0.25, 900, 120, 0.8, 0.35);
    k.tone('triangle', 0.02, 1.1, 196, 185, 0.12, 0.01);
  },
  // 結果の画面：成績の行が1つ出るたびの「カッ」（高さは rate で変える。src/result-show.js）
  result_tick(k) {
    k.noise('bandpass', 0, 0.035, 2600, 0, 1.4, 0.32, 0.001);
    k.tone('triangle', 0, 0.09, 784, 0, 0.26, 0.001);
    k.tone('sine', 0, 0.12, 1568, 0, 0.09, 0.001);
  },
  // 結果の画面：ランクSの判子に重ねる鈴の駆け上がり（約1.1秒）
  result_shine(k) {
    k.seq('triangle', [[1047, 0.05, 0.16], [1319, 0.12, 0.16], [1568, 0.19, 0.16], [2093, 0.26, 0.8]], 0.16);
    k.tone('sine', 0.26, 0.85, 3136, 0, 0.06, 0.002);
    k.tone('sine', 0.36, 0.7, 4186, 0, 0.04, 0.002);
    k.noise('highpass', 0.05, 0.5, 6000, 9000, 0.6, 0.08, 0.05);
  },
  // 結果の画面：ランクAの判子に重ねる鈴（Sより短く、控えめ）
  result_shine_a(k) {
    k.seq('triangle', [[1047, 0.05, 0.14], [1568, 0.13, 0.5]], 0.13);
    k.tone('sine', 0.13, 0.45, 3136, 0, 0.035, 0.002);
  },
  // 結果の画面：最速・ランクなどの更新（きらっ）
  result_new(k) {
    k.seq('triangle', [[2093, 0, 0.1], [2637, 0.06, 0.1], [3136, 0.12, 0.32]], 0.13);
    k.tone('sine', 0.12, 0.36, 4699, 0, 0.04, 0.002);
  },
  gameover(k) {
    k.seq('square', [[523, 0, 0.14], [392, 0.15, 0.14], [330, 0.3, 0.14], [262, 0.45, 0.55]], 0.14, 3000);
    k.seq('triangle', [[131, 0, 0.3], [98, 0.3, 0.7]], 0.25);
  },
  // ---- ドパモード（src/dopa.js）の音。名前は dp_ で始める。どれも短く、ふつうの効果音より小さめ（上に重ねて鳴らすので、割れないように） ----
  // 当たりの鈴。連撃が進むほど、dopa.js が rate で音を上げる
  dp_hit(k) {
    k.tone('triangle', 0, 0.2, 784, 0, 0.2, 0.002);
    k.tone('sine', 0, 0.12, 1568, 0, 0.09, 0.002);
    k.tone('sine', 0, 0.05, 3136, 0, 0.04, 0.001);
  },
  // 当たりの芯（低い「どん」と、軽い「ぱん」）
  dp_thud(k) {
    k.tone('sine', 0, 0.2, 170, 48, 0.5, 0.002);
    k.noise('bandpass', 0, 0.05, 1800, 700, 0.8, 0.3);
  },
  // 金貨。つづけて拾うと、rate で音階を上る
  dp_coin(k) {
    k.tone('triangle', 0, 0.06, 1047, 0, 0.2, 0.002);
    k.tone('triangle', 0.05, 0.24, 1568, 0, 0.2, 0.002);
    k.tone('sine', 0.05, 0.3, 3136, 0, 0.05, 0.002);
  },
  // 褒め言葉が出る音（ぴこん）
  dp_praise(k) {
    k.tone('sine', 0, 0.08, 659, 0, 0.16, 0.003);
    k.tone('triangle', 0.06, 0.22, 988, 0, 0.16, 0.003);
  },
  // 足あと（歩くと、小さく鳴る）
  dp_step(k) {
    k.tone('sine', 0, 0.1, 784, 0, 0.12, 0.003);
    k.tone('sine', 0, 0.05, 2352, 0, 0.025, 0.002);
  },
  // 倒した（ぱらりん、ぱっ）
  dp_kill(k) {
    k.seq('triangle', [[784, 0, 0.12], [1175, 0.05, 0.14], [1568, 0.1, 0.32]], 0.17);
    k.noise('highpass', 0, 0.16, 5200, 0, 0.6, 0.16);
    k.tone('sine', 0, 0.18, 130, 44, 0.35, 0.002);
  },
  // 連撃の節目（鳴り物）
  dp_combo(k) {
    k.seq('square', [[523, 0, 0.08], [659, 0.05, 0.08], [784, 0.1, 0.08], [1047, 0.15, 0.12], [1319, 0.21, 0.34]], 0.09, 4500);
    k.seq('triangle', [[262, 0, 0.12], [392, 0.1, 0.12], [523, 0.21, 0.36]], 0.16);
    k.noise('highpass', 0.21, 0.3, 6000, 0, 0.5, 0.12);
  },
  // 拍手（ぱらぱらと、いくつも重なる）
  dp_clap(k) {
    for (let i = 0; i < 7; i += 1) k.noise('bandpass', i * 0.045 + (i % 3) * 0.011, 0.045, 1500 + (i % 4) * 420, 0, 1.4, 0.2 - i * 0.015);
  },
  // 手びょうし（満足タイムの間の「ぱん」）
  dp_beat(k) {
    k.noise('bandpass', 0, 0.022, 1500, 0, 1.2, 0.26);
    k.noise('bandpass', 0.018, 0.07, 1700, 1100, 1.1, 0.28);
  },
  // 大太鼓（はんこ・大きな祝い）
  dp_drum(k) {
    k.tone('sine', 0, 0.55, 120, 48, 0.75, 0.002);
    k.tone('triangle', 0, 0.14, 240, 90, 0.2, 0.002);
    k.noise('lowpass', 0, 0.09, 1100, 200, 0.8, 0.4);
  },
  // 祝いのらっぱ
  dp_fanfare(k) {
    k.seq('sawtooth', [[523, 0, 0.12], [523, 0.13, 0.07], [523, 0.21, 0.07], [784, 0.29, 0.6]], 0.07, 2600);
    k.seq('square', [[392, 0, 0.12], [392, 0.13, 0.07], [392, 0.21, 0.07], [659, 0.29, 0.6]], 0.05, 2200);
    k.seq('triangle', [[262, 0, 0.26], [262, 0.29, 0.62]], 0.2);
    k.tone('sine', 0.3, 0.6, 2093, 0, 0.04, 0.02);
  },
  // 満足タイムの はじまり（かけ上がって、ひらく）
  dp_fever(k) {
    k.tone('sawtooth', 0, 0.42, 196, 1568, 0.09, 0.05, 3600);
    k.noise('bandpass', 0, 0.42, 500, 5200, 1.6, 0.22, 0.2);
    k.seq('triangle', [[1047, 0.4, 0.7], [1319, 0.42, 0.7], [1568, 0.44, 0.8], [2093, 0.48, 0.9]], 0.1);
    k.tone('sine', 0.4, 0.5, 110, 46, 0.6, 0.002);
    k.noise('highpass', 0.4, 0.5, 5600, 0, 0.5, 0.16);
  },
  // 立て直した（やわらかく、上がる）
  dp_rise(k) {
    k.seq('sine', [[392, 0, 0.16], [523, 0.08, 0.16], [659, 0.16, 0.18], [784, 0.24, 0.42]], 0.2);
    k.tone('triangle', 0.24, 0.4, 1568, 0, 0.06, 0.01);
  },
};

// ---------------------------------------------------------------------------
// BGM（ステップシーケンサー）
// 1小節＝16ステップ。prog はスケール上の度数（0始まり）で、1要素が1小節。
// パターン文字列：'x' 鳴らす、'.' 休み。ベースは 'x' 根音 / 'o' オクターブ上 / '5' 5度。
// melody.rhythm：'x' 発音 / '-' 伸ばす / '.' 休み。degs はスケール度数（発音ごとに順番に使う）。
// ---------------------------------------------------------------------------
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const SONGS = {
  // 荘厳で少し妖しい：短調・ゆったり・オルガン
  title: {
    bpm: 88, key: 57, scale: MINOR, seventh: false,
    prog: [0, 5, 3, 4, 0, 5, 6, 4],
    kick: 'x...............', snare: '........x.......', hat: '....x.......x...',
    bass: 'x.......x.......', bassLen: 7, bassWave: 'triangle',
    pad: 'organ', arp: 'x..x..x..x..x...', arpWave: 'sine', arpOct: 12,
    melody: {
      rhythm: 'x-------x---x---x-----------....x-------x---x---x-------------..',
      degs: [7, 9, 8, 7, 4, 6, 7, 5], oct: 12, wave: 'triangle',
    },
    mix: { kick: 0.5, snare: 0.12, hat: 0.05, bass: 0.35, pad: 0.12, arp: 0.06, lead: 0.07 },
  },
  // 夕方の商店街：軽快・長調寄り・シティポップ風の跳ねるベース
  shimokita: {
    bpm: 120, key: 60, scale: MAJOR, seventh: true, swing: 0.12,
    prog: [3, 2, 5, 0, 3, 2, 1, 4],
    kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'x..o..x.x..5.o..', bassLen: 1.4, bassWave: 'square', bassCut: 700,
    pad: 'stab', stab: '..x...x...x..x..', arp: null,
    melody: {
      rhythm: '..x-x.x---..x.x-x---x.x.x---....',
      degs: [9, 8, 7, 8, 9, 11, 9, 7, 8, 7, 6], oct: 12, wave: 'square', cut: 2500,
    },
    mix: { kick: 0.6, snare: 0.25, hat: 0.06, bass: 0.3, pad: 0.1, arp: 0, lead: 0.06 },
  },
  // 夜のネオン街：速め・短調・刻むシンセベース
  neosaitama: {
    bpm: 140, key: 50, scale: MINOR, seventh: false,
    prog: [0, 5, 2, 6, 0, 5, 6, 4],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx',
    bass: 'xxoxxxoxxxoxxxox', bassLen: 0.7, bassWave: 'sawtooth', bassCut: 900,
    pad: 'pad', arp: 'x.xxx.xxx.xxx.xx', arpWave: 'square', arpOct: 24, arpCut: 3000,
    melody: {
      rhythm: 'x---x---x-x-x-------x---x---x-------............',
      degs: [7, 6, 4, 6, 7, 9, 11, 9, 7], oct: 12, wave: 'sawtooth', cut: 2200,
    },
    mix: { kick: 0.7, snare: 0.3, hat: 0.035, bass: 0.22, pad: 0.06, arp: 0.04, lead: 0.05 },
  },
  // 大聖堂：短調・中速・荘厳なアルペジオと重いキック
  cathedral: {
    bpm: 110, key: 52, scale: MINOR, seventh: false,
    prog: [0, 5, 3, 4, 0, 5, 6, 4],
    kick: 'x.......x..x....', snare: '....x.......x...', hat: '..x...x...x...x.',
    bass: 'x.......x.......', bassLen: 7, bassWave: 'triangle', heavyKick: true,
    pad: 'organ', arp: 'xxxxxxxxxxxxxxxx', arpWave: 'triangle', arpOct: 12, arpSpread: 2,
    melody: {
      rhythm: 'x-------x-------x---x---x-------x-------x-------x-------........',
      degs: [7, 6, 5, 4, 5, 7, 6, 4], oct: 12, wave: 'sine',
    },
    mix: { kick: 0.8, snare: 0.18, hat: 0.03, bass: 0.35, pad: 0.1, arp: 0.08, lead: 0.07 },
  },
  // ボス戦：速い・短調・緊迫感
  boss: {
    bpm: 160, key: 45, scale: MINOR, seventh: false,
    prog: [0, 5, 0, 6, 0, 5, 3, 4],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'xoxoxoxoxoxoxoxo', bassLen: 0.8, bassWave: 'sawtooth', bassCut: 1000,
    pad: 'pad', arp: 'x.x.x.x.xxx.x.x.', arpWave: 'sawtooth', arpOct: 24, arpCut: 2500,
    melody: {
      rhythm: 'x-----x-----x---x-----x-----x---',
      degs: [7, 8, 7, 4, 6, 4, 3], oct: 12, wave: 'square', cut: 2500,
    },
    mix: { kick: 0.75, snare: 0.32, hat: 0.05, bass: 0.22, pad: 0.07, arp: 0.04, lead: 0.05 },
  },
  // ショップ：のんびり・長調
  shop: {
    bpm: 100, key: 65, scale: MAJOR, seventh: false,
    prog: [0, 5, 3, 4],
    kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.',
    bass: 'x...5...x...5...', bassLen: 2, bassWave: 'triangle',
    pad: 'none', arp: 'x.x.x.x.x.x.x.x.', arpWave: 'triangle', arpOct: 12, arpDecay: 0.18,
    melody: {
      rhythm: 'x-x-x---x-----..x-x-x---x-------',
      degs: [4, 5, 4, 2, 3, 4, 3, 1], oct: 12, wave: 'triangle',
    },
    mix: { kick: 0.45, snare: 0.12, hat: 0.04, bass: 0.35, pad: 0, arp: 0.12, lead: 0.1 },
  },
  // 作業用：静かで邪魔にならない
  editor: {
    bpm: 95, key: 62, scale: MAJOR, seventh: true,
    prog: [3, 2, 1, 0],
    kick: 'x......x..x.....', snare: '....x.......x...', hat: '..x...x...x...x.',
    bass: 'x.....x...x.....', bassLen: 3, bassWave: 'sine',
    pad: 'pad', arp: 'x.......x.......', arpWave: 'sine', arpOct: 12,
    melody: {
      rhythm: '........x---x-------............................x---x---x-------',
      degs: [9, 8, 6, 7, 8], oct: 12, wave: 'sine',
    },
    mix: { kick: 0.3, snare: 0.06, hat: 0.025, bass: 0.3, pad: 0.06, arp: 0.06, lead: 0.05 },
  },
  // ステージクリア：ループしない約3秒のジングル
  clear: { oneShot: true, length: 3.0 },
};

// メロディの発音位置を前もって表にしておく（rhythm 文字列から onset と長さを取る）
for (const s of Object.values(SONGS)) {
  if (!s.melody) continue;
  const r = s.melody.rhythm;
  const onsets = new Map();
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    if (r[i] !== 'x') continue;
    let len = 1;
    while (i + len < r.length && r[i + len] === '-') len++;
    onsets.set(i, { deg: s.melody.degs[n % s.melody.degs.length], len });
    n++;
  }
  s.melody.onsets = onsets;
}

// スケール度数 → MIDIノート番号（度数がスケールの段数を超えたらオクターブを上げる）
function degNote(key, scale, deg) {
  const n = scale.length;
  const o = Math.floor(deg / n);
  const i = ((deg % n) + n) % n;
  return key + scale[i] + 12 * o;
}

function chordNotes(s, deg) {
  const ix = s.seventh ? [0, 2, 4, 6] : [0, 2, 4];
  return ix.map((i) => degNote(s.key, s.scale, deg + i));
}

// --- BGM用の楽器 ---
function drumKick(out, T, vol, heavy) {
  oscNote(out, 'sine', T, heavy ? 0.35 : 0.18, heavy ? 120 : 150, heavy ? 35 : 45, vol, 0.002);
  if (heavy) noiseNote(out, 'lowpass', T, 0.08, 1200, 200, 0.7, vol * 0.3, 0.001);
}
function drumSnare(out, T, vol) {
  noiseNote(out, 'bandpass', T, 0.15, 1800, 1200, 0.8, vol, 0.001);
  oscNote(out, 'triangle', T, 0.07, 220, 160, vol * 0.5, 0.001);
}
function drumHat(out, T, vol) {
  noiseNote(out, 'highpass', T, 0.04, 7000, 0, 0.7, vol, 0.001);
}

// パッド：小節の頭で和音を1小節ぶん鳴らす
function playPad(out, s, notes, T, D, vol) {
  if (s.pad === 'organ') {
    // オルガン風：基音＋オクターブ上＋12度上のサイン波
    for (const m of notes) {
      const f = mtof(m);
      oscNote(out, 'sine', T, D, f, 0, vol, 0.08);
      oscNote(out, 'sine', T, D, f * 2, 0, vol * 0.5, 0.08);
      oscNote(out, 'sine', T, D, f * 3, 0, vol * 0.2, 0.08);
    }
  } else if (s.pad === 'pad') {
    // こもったノコギリ波を少しずらして厚みを出す
    for (const m of notes) {
      const f = mtof(m);
      oscNote(out, 'sawtooth', T, D, f, 0, vol * 0.6, D * 0.3, 900);
      oscNote(out, 'sawtooth', T, D, f * 1.004, 0, vol * 0.6, D * 0.3, 900);
    }
  }
}

// 1ステップぶんを時刻 T に予約する
function scheduleStep(p, T) {
  const s = p.song;
  const mix = s.mix;
  const out = p.out;
  const step = p.step;
  const sd = 60 / s.bpm / 4; // 1ステップの秒数
  const si = step % 16;
  const bar = Math.floor(step / 16) % s.prog.length;
  const deg = s.prog[bar];
  if (s.swing && si % 2 === 1) T += sd * s.swing; // 裏拍を少し遅らせて跳ねさせる

  if (s.kick[si] === 'x') drumKick(out, T, mix.kick, s.heavyKick);
  if (s.snare[si] === 'x') drumSnare(out, T, mix.snare);
  if (s.hat[si] === 'x') drumHat(out, T, mix.hat * (si % 4 === 2 ? 1.4 : 1));

  const bc = s.bass[si];
  if (bc && bc !== '.') {
    let m = degNote(s.key - 24, s.scale, deg);
    if (bc === 'o') m += 12;
    else if (bc === '5') m = degNote(s.key - 24, s.scale, deg + 4);
    oscNote(out, s.bassWave || 'triangle', T, sd * (s.bassLen || 0.9), mtof(m), 0, mix.bass, 0.005, s.bassCut || 0);
  }

  const notes = chordNotes(s, deg);
  if (si === 0 && (s.pad === 'organ' || s.pad === 'pad')) playPad(out, s, notes, T, sd * 16, mix.pad);
  if (s.pad === 'stab' && s.stab && s.stab[si] === 'x') {
    // エレピ風の短い和音（三角波＋サイン波）
    for (const m of notes) {
      oscNote(out, 'triangle', T, sd * 1.6, mtof(m), 0, mix.pad * 0.7, 0.004);
      oscNote(out, 'sine', T, sd * 1.6, mtof(m + 12), 0, mix.pad * 0.3, 0.004);
    }
  }

  if (s.arp && s.arp[si] === 'x') {
    const span = notes.length * (s.arpSpread || 1);
    const idx = p.arpIx++ % span;
    const m = notes[idx % notes.length] + 12 * Math.floor(idx / notes.length) + (s.arpOct || 0);
    oscNote(out, s.arpWave || 'triangle', T, s.arpDecay || sd * 0.9, mtof(m), 0, mix.arp, 0.003, s.arpCut || 0);
  }

  const mel = s.melody;
  if (mel) {
    const on = mel.onsets.get(step % mel.rhythm.length);
    if (on) {
      const m = degNote(s.key, s.scale, on.deg) + (mel.oct || 0);
      oscNote(out, mel.wave || 'triangle', T, sd * on.len * 0.95, mtof(m), 0, mix.lead, 0.01, mel.cut || 0);
    }
  }
}

// クリアのジングル（ループしない）
function playClearJingle(out, T) {
  const lead = [[72, 0, 0.15], [76, 0.15, 0.15], [79, 0.3, 0.15], [84, 0.45, 0.3],
    [79, 0.8, 0.15], [84, 0.95, 0.15], [88, 1.1, 1.6]];
  for (const [m, s0, d] of lead) {
    oscNote(out, 'square', T + s0, d, mtof(m), 0, 0.09, 0.005, 4000);
    oscNote(out, 'triangle', T + s0, d, mtof(m - 12), 0, 0.08, 0.005);
  }
  for (const m of [60, 64, 67, 72]) oscNote(out, 'sawtooth', T + 1.1, 1.8, mtof(m), 0, 0.03, 0.05, 1500);
  oscNote(out, 'triangle', T + 1.1, 1.8, mtof(36), 0, 0.3, 0.01);
  for (let i = 0; i < 4; i++) drumSnare(out, T + 0.8 + i * 0.075, 0.12 + i * 0.04);
  drumKick(out, T + 1.1, 0.8, true);
  noiseNote(out, 'highpass', T + 1.1, 1.5, 6000, 0, 0.7, 0.06, 0.002);
}

// --- プレイヤー（1曲ぶんの再生状態） ---
function createPlayer(name) {
  const ctx = st.ctx;
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(st.duckGain);
  const p = { name, out, timer: 0, src: null, step: 0, arpIx: 0, nextTime: 0, song: SONGS[name], dead: false, endTimer: 0 };
  const now = ctx.currentTime;
  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(1, now + XFADE);

  // プログラムで作る曲を鳴らす（ファイルが無い曲、またはファイルが読めなかったとき）
  const startSynth = () => {
    const song = p.song;
    if (!song) {
      // 鳴らせるものが無い：外しておき、次に同じ曲を頼まれたらやり直せるようにする
      if (st.player === p) st.player = null;
      disposePlayer(p);
      return;
    }
    const t0 = ctx.currentTime;
    if (song.oneShot) {
      playClearJingle(out, t0 + 0.05);
      // 鳴り終わったら片付ける。同じ曲を再度呼べば鳴り直すよう、曲名も外す
      p.endTimer = setTimeout(() => {
        if (st.player === p) { st.player = null; if (st.wantBgm === name) st.wantBgm = null; }
        disposePlayer(p);
      }, (song.length + 0.5) * 1000);
      return;
    }
    p.nextTime = t0 + 0.05;
    p.timer = setInterval(() => {
      if (p.dead || !st.ctx) return;
      const t = st.ctx.currentTime;
      // タイマーが長く止まっていた場合は、まとめ鳴らしせずに今から刻み直す
      if (p.nextTime < t - 0.2) p.nextTime = t + 0.05;
      const sd = 60 / song.bpm / 4;
      while (p.nextTime < t + LOOKAHEAD) {
        scheduleStep(p, p.nextTime);
        p.nextTime += sd;
        p.step++; // 丸めない（パターンごとに長さが違うため。数値の上限には実用上届かない）
      }
    }, TICK_MS);
  };

  const file = st.files.bgm.get(name);
  if (file) {
    // ファイル登録あり：読み込み済みならループ再生、未読み込みなら読み込み後に開始。読めなければ合成音。
    const startFile = (buf) => {
      if (p.dead) return;
      if (!buf) { startSynth(); return; }
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.connect(out);
      s.start();
      p.src = s;
    };
    if (file.buffer) startFile(file.buffer);
    else loadFile(file).then(startFile);
    return p;
  }

  startSynth();
  return p;
}

function disposePlayer(p) {
  if (!p || p.dead) return;
  p.dead = true;
  clearInterval(p.timer);
  clearTimeout(p.endTimer);
  if (p.src) { try { p.src.stop(); } catch (_) { /* 既に止まっていてもよい */ } try { p.src.disconnect(); } catch (_) { /* 同上 */ } }
  try { p.out.disconnect(); } catch (_) { /* 同上 */ }
  // ファイルのBGMは、止めたら展開済みのデータを手放す（1曲で数十MBになるため）
  const f = st.files.bgm.get(p.name);
  if (f && (!st.player || st.player === p || st.player.name !== p.name)) { f.buffer = null; f.loading = null; }
}

// フェードアウトしてから片付ける
function fadeOutPlayer(p, sec) {
  if (!p || p.dead) return;
  const ctx = st.ctx;
  const f = Math.max(0.01, finite(sec, 0.5));
  const now = ctx.currentTime;
  const g = p.out.gain;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(0, now + f);
  clearInterval(p.timer); // これ以上新しい音を予約しない（先読みぶんは自然に鳴り終わる）
  setTimeout(() => disposePlayer(p), f * 1000 + 150);
}

function startWantedBgm() {
  if (!st.ctx || st.hiddenSuspended) return;
  const name = st.wantBgm;
  if (st.player && st.player.name === name && !st.player.dead) return;
  if (st.player) fadeOutPlayer(st.player, XFADE);
  st.player = null;
  if (name && (SONGS[name] || st.files.bgm.has(name))) st.player = createPlayer(name);
}

// ---------------------------------------------------------------------------
// ファイル読み込み
// ---------------------------------------------------------------------------
function loadFile(entry) {
  if (entry.buffer) return Promise.resolve(entry.buffer);
  if (entry.loading) return entry.loading;
  if (!st.ctx || typeof fetch === 'undefined') return Promise.resolve(null);
  const job = retry(async (u) => { const res = await fetch(u); return res.ok ? res.arrayBuffer() : null; }, entry.url, QUICK)
    .then((ab) => { if (!ab) throw new Error('読めない'); return ab; })
    .then((ab) => st.ctx.decodeAudioData(ab))
    // 読み込み中に曲が切り替わって手放されたあとなら、保持しない（返すだけ）
    .then((buf) => { if (entry.loading === job) entry.buffer = buf; return buf; })
    .catch((e) => {
      // 失敗したら合成音に戻す（登録自体は残し、loading を消して再試行できるようにする）
      if (entry.loading === job) entry.loading = null;
      if (typeof console !== 'undefined') console.warn('[audio] 読み込み失敗:', entry.url, e);
      if (e.message !== '読めない') trouble.note(`音 ${entry.url}`, e); // 読めないファイルは、retry.js が数える
      return null;
    });
  entry.loading = job;
  return job;
}

function playSfxBuffer(buf, vol, rate) {
  const ctx = st.ctx;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(g); g.connect(st.sfxBus);
  s.start();
  autoDisconnect(s, g); // バッファの末尾で自然に止まる
}

// 声の重なりの決まり。g = { until, pri, last }、t は今の時刻、dur は声の長さ（秒）。鳴らして良ければ、g を進めて true。
//   gap：同じ group の声を、この秒数は続けて鳴らさない。polite：何か鳴っていれば鳴らさない。
//   pri：鳴っている声より弱ければ鳴らさない（同じか強ければ、前の声を止めて鳴らす）。
function voiceGate(g, t, name, pri, opts, dur) {
  const group = (opts && typeof opts.group === 'string' && opts.group) || name;
  const gap = Math.max(0, finite(opts && opts.gap, 0));
  const last = g.last.get(group);
  if (last !== undefined && t - last < gap) return false;
  if (t < g.until && ((opts && opts.polite) || pri < g.pri)) return false;
  g.last.set(group, t); g.until = t + dur; g.pri = pri;
  return true;
}
const VOICE_DUR = 1.2; // まだ読めていない声の、長さの見つもり（秒）
// 鳴っている声・鳴る予定の声を、時刻 at で絞って止める（at より後に始まる予定の声は、始まる前に止まるので鳴らない）
function cutVoices(at) {
  for (const v of st.voices) {
    try { v.g.gain.setTargetAtTime(0, at, 0.015); v.src.stop(at + 0.1); } catch (_) { /* もう止まっていてもよい */ }
  }
}

// 撮影用：鳴らそうとした効果音を、撮影の時計で控える（鳴らし方の決まりは sfx と同じ。同名の連打は間引く）。
function recordSfx(name, opts) {
  const r = st.rec;
  const t = r.clock();
  if (t == null) return; // 動画に入らない間（場面の準備中など）
  if (!st.files.sfx.get(name) && !SFX[name]) return;
  const last = r.last.get(name);
  if (last !== undefined && t - last < SFX_GAP) return;
  r.last.set(name, t);
  const vol = clamp(finite(opts && opts.vol, 1), 0, 4);
  const rate = clamp(finite(opts && opts.rate, 1), 0.25, 4);
  if (vol <= 0) return;
  r.list.push({ t: Math.round(t * 1000) / 1000, name, vol, rate });
}

// ---------------------------------------------------------------------------
// ノード構成とタブの表示状態
// ---------------------------------------------------------------------------
function makeComp(ctx) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  return comp;
}
function buildGraph() {
  const ctx = st.ctx;
  st.comp = makeComp(ctx);
  st.master = ctx.createGain();
  st.sfxBus = ctx.createGain();
  st.bgmBus = ctx.createGain();
  st.duckGain = ctx.createGain();
  st.master.gain.value = st.vol.master;
  st.sfxBus.gain.value = st.vol.sfx;
  st.bgmBus.gain.value = st.vol.bgm;
  st.duckGain.gain.value = 1;
  st.sfxBus.connect(st.master);
  st.voiceBus = ctx.createGain();
  st.voiceBus.gain.value = st.vol.voice;
  st.voiceBus.connect(st.master);
  st.duckGain.connect(st.bgmBus);
  st.bgmBus.connect(st.master);
  st.master.connect(st.comp);
  st.comp.connect(ctx.destination);
}

// 測定用：いま出している音（コンプレッサーの後）の大きさを読む口。使うときに作る（audio.meter）。
let meterNode = null, meterBuf = null, meterSilent = false;

function hookVisibility() {
  if (st.visHooked || typeof document === 'undefined') return;
  st.visHooked = true;
  document.addEventListener('visibilitychange', () => {
    if (!st.ctx) return;
    if (document.hidden) {
      st.hiddenSuspended = true;
      st.ctx.suspend().catch(() => {});
    } else {
      st.hiddenSuspended = false;
      st.ctx.resume().then(() => startWantedBgm()).catch(() => {});
    }
  });
}

// ---------------------------------------------------------------------------
// 公開API
// ---------------------------------------------------------------------------
export const audio = {
  // 最初のユーザー操作で呼ぶ。何度呼んでもよい
  unlock() {
    try {
      if (typeof window === 'undefined') return;
      if (!st.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        st.ctx = new AC();
        buildGraph();
        hookVisibility();
        // 登録済みのファイルを読み込み始める
        for (const e of st.files.sfx.values()) loadFile(e);
        for (const e of st.files.voice.values()) if (!e.lazy) loadFile(e);
        // BGM は長いので、鳴らすときに読み込む（先に全部読むとメモリを使いすぎる）
      }
      if (typeof document !== 'undefined' && document.hidden) st.hiddenSuspended = true;
      if (st.ctx.state === 'suspended' && !st.hiddenSuspended) {
        st.ctx.resume().then(() => startWantedBgm()).catch(() => {});
      } else {
        startWantedBgm();
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[audio] unlock 失敗', e);
      trouble.note('音', e);
    }
  },

  // 効果音。opts = { vol = 1, rate = 1 }。未知の名前・unlock 前は何もしない
  sfx(name, opts) {
    try {
      // 撮影中は、鳴らさずに控えるだけ（撮影は実時間より遅く進むので、そのまま鳴らすと音がずれる）
      if (st.rec) { recordSfx(name, opts); return; }
      const ctx = st.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const file = st.files.sfx.get(name);
      const synth = SFX[name];
      if (!file && !synth) return;
      const now = ctx.currentTime;
      const last = st.lastSfx.get(name);
      if (last !== undefined && now - last < SFX_GAP) return; // 同名の連打を間引く
      st.lastSfx.set(name, now);
      const vol = clamp(finite(opts && opts.vol, 1), 0, 4);
      const rate = clamp(finite(opts && opts.rate, 1), 0.25, 4);
      if (vol <= 0) return;
      if (file && file.buffer) { playSfxBuffer(file.buffer, vol, rate); return; }
      if (file && !file.buffer) loadFile(file); // 読み込み中は合成音で代用
      if (!synth) return;
      const g = ctx.createGain();
      g.gain.value = vol;
      g.connect(st.sfxBus);
      synth(makeKit(g, now + 0.005, rate));
      // 一番長い効果音（約1.8秒÷rate）が鳴り終わった後で、まとめ用のゲインを外す
      setTimeout(() => { try { g.disconnect(); } catch (_) { /* 既に外れていてもよい */ } }, (2.0 / rate) * 1000 + 300);
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[audio] sfx 失敗', name, e);
      trouble.note(`音 ${name}`, e);
    }
  },

  // BGM。同じ曲なら何もしない。別の曲ならクロスフェード。未知の名前なら停止
  bgm(name) {
    try {
      const known = SONGS[name] || st.files.bgm.has(name);
      if (!known) { audio.stopBgm(); return; }
      if (st.wantBgm === name && st.player && !st.player.dead) return;
      st.wantBgm = name;
      startWantedBgm(); // unlock 前なら名前だけ覚えておき、unlock 時に開始する
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[audio] bgm 失敗', name, e);
      trouble.note(`音 ${name}`, e);
    }
  },

  hasBgm(name) { return !!(SONGS[name] || st.files.bgm.has(name)); },

  stopBgm(fadeSec = 0.5) {
    st.wantBgm = null;
    if (st.player && st.ctx) fadeOutPlayer(st.player, fadeSec);
    else if (st.player) disposePlayer(st.player);
    st.player = null;
  },

  // カットイン中などに BGM を一時的に下げて戻す
  duck(sec = 1.5, level = 0.35) {
    if (!st.ctx) return;
    const g = st.duckGain.gain;
    const now = st.ctx.currentTime;
    const hold = Math.max(0.05, finite(sec, 1.5));
    const lv = clamp(finite(level, 0.35), 0, 1);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(lv, now + 0.08);
    g.setValueAtTime(lv, now + 0.08 + hold);
    g.linearRampToValueAtTime(1, now + 0.08 + hold + 0.4);
  },

  // <audio>・<video> の要素（長い曲・動画）を、ゲームの音の経路へつなぐ。kind：'bgm'（曲）／'sfx'（効果音）。
  // つながないで要素のまま鳴らすと、最後のコンプレッサー（小さい音を約 6dB 持ち上げる）を通らないので、
  // 同じ大きさの曲でも、ゲームの曲よりずっと小さく聞こえる（2026-12-25 ユーザーの指摘：対バンの3曲と MV）。
  // つないだ要素の volume は 1 のままにして、大きさは返した物の set(倍率) で決める（設定の音量は、経路の側で掛かる）。
  // 1つの要素は1回しかつなげない。つなげなかったら null（そのときは、呼ぶ側が要素の volume で鳴らす）。
  media(el, kind = 'bgm') {
    const ctx = st.ctx;
    const to = kind === 'bgm' ? st.duckGain : st.sfxBus;
    // 先に行き先を確かめる：要素を一度つないでしまうと、行き先が無いとき、その要素は鳴らなくなる
    if (!ctx || !el || !to || typeof ctx.createMediaElementSource !== 'function') return null;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {}); // 止まっていたら起こす（止まったままだと、つないだ要素は無音になる）
      const g = ctx.createGain();
      g.connect(to);
      const src = ctx.createMediaElementSource(el);
      src.connect(g);
      try { el.volume = 1; } catch (_) { /* 変えられない端末は、そのまま */ }
      return {
        set(v) { g.gain.value = clamp(finite(v, 1), 0, 8); },
        close() { try { src.disconnect(); g.disconnect(); } catch (_) { /* 既に切れていてもよい */ } },
      };
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[audio] media をつなげなかった', e);
      return null;
    }
  },

  // 測定用（確認の道具）：いま出している音の大きさ { rms, peak }（dBFS。直前の 0.2 秒弱）。音が無ければ -Infinity。
  // silent=true を渡すと、スピーカーへは出さずに測る（false で戻す。渡さなければ変えない）。
  // 曲どうしの大きさをそろえるときは、設定の音量をそろえ、数秒おきに何度か読んで平均する（README「音の大きさを測る」）。
  meter(silent) {
    const ctx = st.ctx;
    if (!ctx) return null;
    if (!meterNode) { meterNode = ctx.createAnalyser(); meterNode.fftSize = 8192; meterBuf = new Float32Array(meterNode.fftSize); st.comp.connect(meterNode); }
    if (typeof silent === 'boolean' && silent !== meterSilent) {
      meterSilent = silent;
      try { if (silent) st.comp.disconnect(ctx.destination); else st.comp.connect(ctx.destination); } catch (_) { /* 既にその形ならよい */ }
    }
    meterNode.getFloatTimeDomainData(meterBuf);
    let sum = 0, peak = 0;
    for (let i = 0; i < meterBuf.length; i += 1) { const x = meterBuf[i]; sum += x * x; if (Math.abs(x) > peak) peak = Math.abs(x); }
    const db = (x) => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -Infinity);
    return { rms: db(Math.sqrt(sum / meterBuf.length)), peak: db(peak), silent: meterSilent };
  },

  // 音量。kind: 'master' | 'bgm' | 'sfx' | 'voice'、v: 0..1
  setVolume(kind, v) {
    if (!(kind in st.vol)) return;
    st.vol[kind] = clamp(finite(v, st.vol[kind]), 0, 1);
    saveVolume();
    applyVolume();
  },

  getVolume(kind) {
    return kind in st.vol ? st.vol[kind] : 0;
  },

  // 音声ファイルの登録。kind: 'sfx' | 'bgm' | 'voice'
  // opts.lazy：はじめには読まない（loadVoices か、はじめて鳴らそうとしたときに読む）
  // opts.gain：その声だけに掛ける倍率（声の大きさの直し。src/voice-gain.js）
  registerFile(kind, name, url, opts) {
    if (kind !== 'sfx' && kind !== 'bgm' && kind !== 'voice') return;
    if (typeof name !== 'string' || typeof url !== 'string') return;
    const entry = { url, buffer: null, loading: null, lazy: !!(opts && opts.lazy), gain: clamp(finite(opts && opts.gain, 1), 0, 2) };
    st.files[kind].set(name, entry);
    if (st.ctx && kind !== 'bgm' && !entry.lazy) loadFile(entry);
  },
  // あとまわしにした声（lazy）を、名前の頭で選んで読みはじめる（キャラ専用の声・ボスとして出るキャラの声）。but：名前にこの字がある声は、読まない
  loadVoices(prefix, but = '') {
    for (const [name, e] of st.files.voice) if (e.lazy && name.startsWith(prefix) && !(but && name.includes(but))) { e.lazy = false; if (st.ctx) loadFile(e); }
  },

  // 名前を選んで読みはじめる／手放す（小話の声。長い声が何本もあるので、その話の分だけを持つ。prologue.js・play.js）
  warmVoices(names) { for (const n of names) { const e = st.files.voice.get(n); if (e && st.ctx) loadFile(e); } },
  dropVoices(names) { for (const n of names) { const e = st.files.voice.get(n); if (e) { e.buffer = null; e.loading = null; } } },
  voiceReady(name) { const e = st.files.voice.get(name); return !!(e && e.buffer); },
  // 鳴っている声の、残りの秒（鳴り終わっていれば、そのあとの秒をマイナスで返す）
  voiceLeft() { return st.ctx ? st.voiceGate.until - st.ctx.currentTime : -Infinity; },

  // 声（キャラのボイス）。登録されたファイルだけが鳴る（合成の代わりは無い）。同時に鳴るのは1つ。
  // opts: { vol, pri, polite, gap, group, delay }（重なりの決まりは voiceGate）。鳴らした（鳴らす予約をした）ら true。
  voice(name, opts) {
    try {
      const file = st.files.voice.get(name);
      if (!file) return false;
      const pri = finite(opts && opts.pri, 1);
      const vol = clamp(finite(opts && opts.vol, 1), 0, 2) * file.gain;
      const delay = clamp(finite(opts && opts.delay, 0), 0, 5);
      if (vol <= 0) return false;
      const dur = file.buffer ? file.buffer.duration : VOICE_DUR;
      // 撮影中は、鳴らさずに控えるだけ（効果音と同じ）
      if (st.rec) {
        const t0 = st.rec.clock();
        if (t0 == null) return false;
        if (!voiceGate(st.rec.gate, t0 + delay, name, pri, opts, dur)) return false;
        // これより後に鳴る予定だった声は、取り消す（本番と同じ）
        const L = st.rec.list;
        for (let i = L.length - 1; i >= 0; i -= 1) if (L[i].voice && L[i].t > t0 + delay) L.splice(i, 1);
        st.rec.list.push({ t: Math.round((t0 + delay) * 1000) / 1000, name, vol, rate: 1, voice: true });
        return true;
      }
      const ctx = st.ctx;
      if (!ctx || ctx.state !== 'running') return false;
      if (!file.buffer) { loadFile(file); return false; } // 読めていない間は、鳴らさない
      const at = ctx.currentTime + delay;
      if (!voiceGate(st.voiceGate, at, name, pri, opts, dur)) return false;
      // ほかの声は、この声が始まる所で短く絞って止める。まだ始まっていない声（遅らせて鳴らす予定の声）は、鳴らさずに終わる。
      cutVoices(at);
      const src = ctx.createBufferSource();
      src.buffer = file.buffer;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(g); g.connect(st.voiceBus);
      src.start(at);
      const v = { src, g };
      st.voices.add(v);
      src.onended = () => {
        try { src.disconnect(); g.disconnect(); } catch (_) { /* 既に切れていてもよい */ }
        st.voices.delete(v);
      };
      return true;
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[audio] voice 失敗', name, e);
      trouble.note(`音 ${name}`, e);
      return false;
    }
  },
  // 鳴っている声を止める（場面が変わるときなど）
  stopVoice() {
    st.voiceGate.until = 0;
    if (st.ctx) cutVoices(st.ctx.currentTime);
  },

  // 撮影用（tools/trailer.js）：効果音を鳴らさずに、list へ { t, name, vol, rate } を足していく。
  // clock は動画の時刻（秒）を返す関数。null を返す間は控えない。list を渡さなければ、控えるのをやめて、ふだんどおり鳴らす。
  record(list, clock) { st.rec = list ? { list, clock, last: new Map(), gate: { until: 0, pri: 0, last: new Map() } } : null; },

  // 撮影用：控えた効果音を、1本の音（左右2チャンネルの AudioBuffer）に組み立てる。seconds は全体の長さ。
  // 本番と同じつなぎ（効果音のまとめ → 全体の音量 → コンプレッサー）で、実時間を待たずに作る。曲は入らない。
  async renderSfx(events, seconds, sampleRate = 48000) {
    const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (!OAC) throw new Error('OfflineAudioContext が無い');
    const off = new OAC(2, Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate);
    // ファイルの効果音は、先に読んでおく（組み立ての途中では待てない）
    // 声（voice: true）は、効果音と名前が重なっても良いよう、頭に 'voice:' を付けて持つ
    const bufs = new Map();
    const keyOf = (e) => (e.voice ? 'voice:' : '') + e.name;
    for (const e of events) {
      const key = keyOf(e);
      if (bufs.has(key)) continue;
      bufs.set(key, null);
      const f = (e.voice ? st.files.voice : st.files.sfx).get(e.name);
      if (!f) continue;
      let b = f.buffer;
      if (!b) {
        try { b = await off.decodeAudioData(await (await fetch(f.url)).arrayBuffer()); } catch (_) { b = null; }
      }
      bufs.set(key, b);
    }
    const bus = off.createGain();
    bus.gain.value = DEFAULT_VOL.sfx * DEFAULT_VOL.master;
    const comp = makeComp(off);
    bus.connect(comp); comp.connect(off.destination);
    // 合成の部品は st.ctx を使うので、並べる間だけ差し替える（途中で待たない）
    const live = st.ctx, liveNoise = st.noiseBuf;
    st.ctx = off; st.noiseBuf = null;
    let prevVoice = null;
    try {
      // 声を止める所が前後しないよう、時刻の順に並べる
      for (const e of events.slice().sort((a, b) => a.t - b.t)) {
        if (!(e.t >= 0) || e.t >= seconds) continue;
        const g = off.createGain();
        g.gain.value = e.vol;
        g.connect(bus);
        const b = bufs.get(keyOf(e));
        if (e.voice) {
          // 声は、同時に1つ。次の声が始まる所で、前の声を絞って止める（本番と同じ）
          if (!b) continue;
          if (prevVoice) { prevVoice.g.gain.setTargetAtTime(0, e.t, 0.015); prevVoice.src.stop(e.t + 0.1); }
          const src = off.createBufferSource();
          src.buffer = b;
          src.connect(g); src.start(e.t);
          prevVoice = { src, g };
        } else if (b) {
          const src = off.createBufferSource();
          src.buffer = b; src.playbackRate.value = e.rate;
          src.connect(g); src.start(e.t);
        } else if (SFX[e.name]) {
          SFX[e.name](makeKit(g, e.t + 0.005, e.rate));
        }
      }
    } finally {
      st.ctx = live; st.noiseBuf = liveNoise;
    }
    return off.startRendering();
  },

  // 確認ページ用：名前の一覧
  get sfxNames() { return Object.keys(SFX); },
  get voiceNames() { return [...st.files.voice.keys()]; },
  get bgmNames() { return Object.keys(SONGS); },
};

export default audio;
