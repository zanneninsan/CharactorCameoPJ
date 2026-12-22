// 進行状況（レベル、経験値、金貨、覚えた技、クリア記録）の保存。
const KEY = 'zanact.save.v1';

// 布教所で覚える技・強化。max は買える回数。名前と値段は仮。
export const SKILLS = [
  { id: 'doubleJump', name: '二段跳び', desc: '空中でもう一度跳べる', price: 30, max: 1 },
  { id: 'launcher', name: '打ち上げ', desc: '↑＋攻撃。敵を上へ打ち上げる', price: 30, max: 1 },
  { id: 'dive', name: '急降下蹴り', desc: '空中で ↓＋攻撃', price: 30, max: 1 },
  { id: 'airDash', name: '空中ダッシュ', desc: '空中でもダッシュできる', price: 40, max: 1 },
  { id: 'combo4', name: '掌底', desc: '攻撃の4段目。敵を吹き飛ばす', price: 50, max: 1 },
  { id: 'tea', name: 'お茶の時間', desc: '↓＋必殺。ゲージ1本で体力を回復', price: 60, max: 1 },
  { id: 'pillar', name: '昇天十字', desc: '↑＋必殺。まわりの敵をまとめて打ち上げる', price: 80, max: 1 },
  { id: 'hpUp', name: '体力の上限＋20', desc: '', price: 40, max: 5 },
  { id: 'atkUp', name: '攻撃力＋15%', desc: '', price: 50, max: 5 },
  { id: 'gaugeUp', name: 'ゲージのたまり＋25%', desc: '', price: 45, max: 3 },
];

// 難しさ。数字はすべて仮。
//   dmg：敵から受ける傷の倍率。
//   floor：1発の重さの下限。標準の一撃（balance.js の STD_HIT）が、体力の上限のこの割合を下回らない。
//          育って体力が増えても、「むずかしい」より上では、1発がそれ以上は軽くならない（やさしいは下限なし）。
//   hp：敵の体力の倍率。gain：経験値と金貨の倍率。
//   foe：敵の体力の下限。敵の体力の倍率が「自機の攻撃力 × この値」を下回らない（balance.js の foeHp）。
//        育って攻撃力が増えても、「むずかしい」より上では、敵がそれ以上は早く倒れなくなる。
//   lives：残機（やられても、中間地点からやり直せる回数。使い切ってやられると、ゲームオーバー）。
//   drop：倒した敵が回復（ラーメン）を落とす出やすさの倍率。speed：敵と敵の弾の速さの倍率。
//   luna：ルナティックだけの強化（敵の増援、離れて倒すと撃ち返す。src/lunatic.js と play.js）。
export const DIFFS = [
  { id: 'easy', name: 'やさしい', dmg: 0.8, floor: 0, hp: 0.8, foe: 0, gain: 1, lives: 4, drop: 1.5, speed: 1 },
  { id: 'normal', name: 'ふつう', dmg: 1.4, floor: 0.07, hp: 1, foe: 0, gain: 1, lives: 2, drop: 1, speed: 1 },
  { id: 'hard', name: 'むずかしい', dmg: 2.0, floor: 0.17, hp: 1.3, foe: 0.6, gain: 1.3, lives: 2, drop: 0.6, speed: 1 },
  { id: 'lunatic', name: 'ルナティック', dmg: 2.6, floor: 0.25, hp: 1.5, foe: 0.75, gain: 1.6, lives: 1, drop: 0, speed: 1.2, luna: true },
];

function fresh() {
  return { lv: 1, exp: 0, coins: 0, skills: {}, cleared: {}, best: {}, char: '', diff: 'normal', medals: {}, total: { kills: 0, coins: 0, clears: 0, daily: 0 }, seals: {}, dex: {}, feats: {}, colors: {} };
}

// 読み込んだ記録を、1つずつ確かめて取り込む（欄が欠けている・型が違う記録でも起動できるように）。知らない欄は捨てる。
function clean(src) {
  const d = fresh();
  if (src && typeof src === 'object') {
    const num = (v, min, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.floor(Number(v))) : def);
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    d.lv = Math.min(999, num(src.lv, 1, 1)); d.exp = num(src.exp, 0, 0); d.coins = num(src.coins, 0, 0);
    d.skills = obj(src.skills); d.cleared = obj(src.cleared); d.best = obj(src.best);
    // 使うキャラ（'' は残念院さん）。知らない名前は characters.js が残念院さんとして扱う。
    d.char = typeof src.char === 'string' ? src.char.slice(0, 32) : '';
    for (const k of Object.keys(d.skills)) d.skills[k] = num(d.skills[k], 0, 0);
    for (const k of Object.keys(d.best)) {
      const b = d.best[k];
      if (!b || typeof b !== 'object' || !Number.isFinite(b.time)) { delete d.best[k]; continue; }
      // ランクは S/A/B/C だけ。知らない値は「まだ無い」として扱う。
      d.best[k] = { time: b.time, maxCombo: num(b.maxCombo, 0, 0), ...(['S', 'A', 'B', 'C'].includes(b.rank) ? { rank: b.rank } : {}), ...(b.hard === true ? { hard: true } : {}), ...(b.luna === true ? { luna: true } : {}), ...(Number.isFinite(b.score) ? { score: Math.max(0, Math.floor(b.score)) } : {}), ...(Number.isFinite(b.wave) ? { wave: Math.max(0, Math.floor(b.wave)) } : {}), ...(Number.isFinite(b.seed) ? { seed: Math.max(0, Math.floor(b.seed)) } : {}) };
    }
    d.diff = DIFFS.some((x) => x.id === src.diff) ? src.diff : 'normal';
    const md = obj(src.medals);
    for (const k of Object.keys(md)) if (md[k] === true) d.medals[k.slice(0, 32)] = true;
    const tt = obj(src.total);
    d.total = { kills: num(tt.kills, 0, 0), coins: num(tt.coins, 0, 0), clears: num(tt.clears, 0, 0), daily: num(tt.daily, 0, 0) };
    // 金の印：話ごとに、取った印のビット（0〜7）。図鑑：敵の種類ごとの倒した数。
    const sl = obj(src.seals);
    for (const k of Object.keys(sl)) { const v = num(sl[k], 0, 0) & 7; if (v) d.seals[k.slice(0, 32)] = v; }
    const dx = obj(src.dex);
    for (const k of Object.keys(dx)) { const v = Math.min(9999999, num(dx[k], 0, 0)); if (v) d.dex[k.slice(0, 32)] = v; }
    // キャラ別の実績の元になる数（src/feats.js）。キャラのID → { st: 終えた話, kills, combo, boss, s, nd, hard, sp }
    const ft = obj(src.feats);
    for (const k of Object.keys(ft).slice(0, 16)) {
      const f = obj(ft[k]), fs = obj(f.st), st = {};
      for (const s of Object.keys(fs).slice(0, 64)) if (fs[s] === true) st[s.slice(0, 32)] = true;
      const o = { st, kills: Math.min(9999999, num(f.kills, 0, 0)), combo: Math.min(9999, num(f.combo, 0, 0)), boss: Math.min(999999, num(f.boss, 0, 0)) };
      for (const flag of ['s', 'nd', 'hard', 'sp']) if (f[flag] === true) o[flag] = true;
      d.feats[k.slice(0, 32)] = o;
    }
    // 選んでいる色ちがい（キャラのID → 色のID）。知らない色・まだ解放していない色は、characters.js が元の色として扱う。
    const cl = obj(src.colors);
    for (const k of Object.keys(cl).slice(0, 16)) if (typeof cl[k] === 'string' && cl[k]) d.colors[k.slice(0, 32)] = cl[k].slice(0, 16);
  }
  return d;
}

// 記録の引っこし（別のブラウザ・端末へ移す）。書き出した文字は、頭の目印のあとに、記録の JSON を base64 にしたものが続く。
const PORT_HEAD = 'ZANACT1:';
const PORT_MAX = 400000; // 読み込む文字の長さの上限
const BACKUP_KEY = 'zanact.save.backup'; // 読み込む前の記録の控え（1回ぶん）
const toB64 = (text) => { let b = ''; for (const c of new TextEncoder().encode(text)) b += String.fromCharCode(c); return btoa(b); };
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

export const save = {
  data: fresh(),
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        this.data = clean(JSON.parse(raw));
      }
    } catch { this.data = fresh(); }
    return this.data;
  },
  store() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* 保存できない環境では何もしない */ }
  },
  // 記録を、引っこし用の文字にする。
  exportText() { return PORT_HEAD + toB64(JSON.stringify(this.data)); },
  // 引っこし用の文字から読み込む。読めたら、いまの記録を控えへ移してから置きかえて true。読めなければ、何も変えずに false。
  // 中身は、起動のときと同じ確かめ方（clean）を通す。
  importText(text) {
    try {
      const t = String(text).trim();
      if (t.length > PORT_MAX || !t.startsWith(PORT_HEAD)) return false;
      const b64 = t.slice(PORT_HEAD.length).replace(/\s+/g, '');
      if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return false;
      const src = JSON.parse(fromB64(b64));
      // 記録らしい形（レベルの数字がある）だけ受ける
      if (!src || typeof src !== 'object' || Array.isArray(src) || !Number.isFinite(Number(src.lv)) || Number(src.lv) < 1) return false;
      const next = clean(src);
      try { localStorage.setItem(BACKUP_KEY, JSON.stringify(this.data)); } catch { /* 控えを置けなくても読み込む */ }
      this.data = next; this.store();
      return true;
    } catch { return false; }
  },
  hasBackup() { try { return localStorage.getItem(BACKUP_KEY) != null; } catch { return false; } },
  // 読み込む前の記録へ戻す（控えと、いまの記録を入れかえる。もう一度選ぶと、読み込んだ記録へ戻る）。
  restoreBackup() {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (!raw) return false;
      const prev = clean(JSON.parse(raw));
      localStorage.setItem(BACKUP_KEY, JSON.stringify(this.data));
      this.data = prev; this.store();
      return true;
    } catch { return false; }
  },
  // 記録を消す。使うキャラと難しさ（遊び方の設定）は残す。キャラ別の実績も消えるので、色ちがいは元の色へ戻る。
  reset() { const ch = this.data.char, df = this.data.diff; this.data = fresh(); this.data.char = ch; this.data.diff = df; this.store(); },
  diff() { return DIFFS.find((x) => x.id === this.data.diff) || DIFFS[1]; },
  skill(id) { return this.data.skills[id] || 0; },
  maxHp() { return 100 + (this.data.lv - 1) * 12 + this.skill('hpUp') * 20; },
  atk() { return 1 + (this.data.lv - 1) * 0.08 + this.skill('atkUp') * 0.15; },
  gaugeRate() { return 1 + this.skill('gaugeUp') * 0.25; },
  expNext() { return 50 + this.data.lv * 40; },
  // 経験値を足す。上がったレベル数を返す。
  addExp(n) {
    this.data.exp += n;
    let ups = 0;
    while (this.data.exp >= this.expNext() && this.data.lv < 50) { this.data.exp -= this.expNext(); this.data.lv += 1; ups += 1; }
    return ups;
  },
};
