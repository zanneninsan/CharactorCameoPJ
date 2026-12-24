// 受ける傷の決め方。難しさ（save.js の DIFFS）、話の進み、自機の育ち方から、1発の傷を決める。数字はすべて仮。
//
// 0.4.2 までは「敵の傷 × 難しさの倍率」だけで、敵の傷は 6〜22 のまま、自機の体力だけがレベルごとに 12 ずつ増えた。
// 育つほど1発が体力の数％になり、「むずかしい」でも一度もやられない、という報告があった（2026-12-22）。
// 直し方は2つ：
//   1. 話が進むほど、敵の攻めが強くなる（powerOfIndex）。ひととおり遊んで着くレベルなら、1発の重さがおよそ同じに保たれる。
//   2. 難しさごとに、1発の重さの下限を置く（DIFFS の floor）。育ちきっても、「むずかしい」以上では1発がそれ以上は軽くならない。
// 苦手な人は、難しさを下げる（やさしいは下限なし・残機が多い）か、レベルを上げて体力を増やすと楽になる。
//
// 敵の体力も同じ考え方（foeHp）。自機の攻撃力はレベルごとに 8% ずつ増えるのに、敵の体力は話が進んでも変わらないので、
// 育ちきると、どの敵も攻める前に倒れた（レベル50・全強化の自動操作が、よけずに「ルナティック」の第十八話を、やられずに抜けた）。
// 「むずかしい」以上では、敵の体力に、自機の攻撃力に合わせた下限を置く（DIFFS の foe）。

// 標準の一撃（敵のふつうの攻撃1発ぶんの傷）。下限の割合は、この重さの1発に対して決めてある。
export const STD_HIT = 12;
// 「ふつう」の傷の倍率（穴・トゲは、これを基準にして難しさを掛ける）
const NORMAL_DMG = 1.4;

// ものがたりの話の順（0 始まり）から、敵の攻めの強さ。1話ごとに 8% ずつ増す。
export const powerOfIndex = (i) => 1 + 0.08 * Math.max(0, i);
// ものがたり以外の遊び方の、敵の攻めの強さ（stageId か、play へ渡す power で選ぶ）
export const MODE_POWER = { rush: 1.8, daily: 1.5, random: 1.5, special1: 1.6, special2: 1.6, t1: 1.5, t2: 1.5, t3: 1.5 };

// 敵の体力。base：敵の元の体力。o：{ diff, tough, atk, min }。atk：自機の攻撃力（save.atk()。レベル1・強化なしで 1）。
//   min：その敵だけの下限（スペシャルステージのライバル。どの難しさでも、育ちきった自機に一瞬で倒されないように）。
//   難しさの倍率 × 話ごとの強さ。ただし、自機の攻撃力 × 下限（DIFFS の foe）を下回らない。
//   下限 0.75 なら、どれだけ育っても、敵を倒すのに要る手数が「レベル1で、ふつうの敵を倒す手数」の 75% より減らない。
export function foeHp(base, o) {
  const d = o.diff || {};
  const m = Math.max((d.hp || 1) * (o.tough || 1), (o.atk || 1) * Math.max(d.foe || 0, o.min || 0));
  return Math.max(1, Math.round(base * m));
}

// 1発の傷。base：敵・しかけの元の傷。o：{ diff, power, tough, scale, maxHp, hazard }。
//   diff：難しさ（DIFFS の1つ）。power：話の進みの倍率。tough：話ごとの強さ（levels.js）。scale：生き残り戦の波の倍率。
//   maxHp：自機の体力の上限。hazard：穴・トゲ（敵ではないしかけ。「ふつう」を1倍として、難しさを掛ける）。
export function hitDamage(base, o) {
  const d = o.diff || {};
  const m = o.hazard ? (d.dmg || NORMAL_DMG) / NORMAL_DMG : (d.dmg || 1);
  const flat = base * m * (o.power || 1) * (o.tough || 1) * (o.scale || 1);
  const floor = (o.maxHp || 0) * (d.floor || 0) * (base / STD_HIT);
  return Math.max(1, Math.round(Math.max(flat, floor)));
}
