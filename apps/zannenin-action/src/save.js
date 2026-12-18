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

function fresh() {
  return { lv: 1, exp: 0, coins: 0, skills: {}, cleared: {}, best: {}, char: '' };
}

export const save = {
  data: fresh(),
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        // 欄が欠けている・型が違う記録でも起動できるよう、1つずつ確かめて取り込む
        const src = JSON.parse(raw);
        const d = fresh();
        if (src && typeof src === 'object') {
          const num = (v, min, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.floor(Number(v))) : def);
          const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
          d.lv = Math.min(999, num(src.lv, 1, 1)); d.exp = num(src.exp, 0, 0); d.coins = num(src.coins, 0, 0);
          d.skills = obj(src.skills); d.cleared = obj(src.cleared); d.best = obj(src.best);
          // 使うキャラ（'' は残念院さん）。知らない名前は characters.js が残念院さんとして扱う。
          d.char = typeof src.char === 'string' ? src.char.slice(0, 32) : '';
          for (const k of Object.keys(d.skills)) d.skills[k] = num(d.skills[k], 0, 0);
          for (const k of Object.keys(d.best)) if (!d.best[k] || typeof d.best[k] !== 'object' || !Number.isFinite(d.best[k].time)) delete d.best[k];
        }
        this.data = d;
      }
    } catch { this.data = fresh(); }
    return this.data;
  },
  store() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* 保存できない環境では何もしない */ }
  },
  reset() { const ch = this.data.char; this.data = fresh(); this.data.char = ch; this.store(); },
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
