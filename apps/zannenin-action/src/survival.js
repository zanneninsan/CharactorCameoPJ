// 生き残り戦の決まり（波の中身・ゴールの波・区切りの波・ゴールしたかの見分け）。2026-12-27 にゴールを追加（ユーザー指定：「死ぬ以外の終わり方が欲しい」）。
// 数字・名前・文はすべて仮。ここは計算だけ（ほかのファイルを読まない。records.js からも play.js からも使うので、輪にならないように）。
// 流れ（敵を出す・クリアの演出・記録）は play.js と play/outcome.js、画面は survival-show.js、記録は records.js の recordSurvival。
//
// ゴールの波を倒し切ると「生き残った！」。そこで終えるか、果ての無い延長戦へ進むかを選ぶ。難しさで波の数は変えない
// （記録は難しさをまたいで1つなので、同じ「第15波」が、どの人にも同じ意味になるように。苦手な人は「やさしい」で届く）。
export const GOAL_WAVE = 15;
export const STEP_WAVE = 5; // この数ごとに「第N波 突破！」と差し入れ

// ゴールまで、あと何波（ゴールの波に着いたら 0）
export const goalLeft = (wave) => Math.max(0, GOAL_WAVE - wave);
export const isStep = (wave) => wave > 0 && wave % STEP_WAVE === 0;
// つぎへ進んでよい、残りの敵の数。波が進むと、前の波が少し残っているうちに次が来る。区切りの波とゴールの波は、倒し切るまで来ない
export const leftOk = (wave) => (isStep(wave) || wave === GOAL_WAVE ? 0 : Math.min(3, Math.floor(wave / 6)));

// その波の敵の並び。波が進むと、数と種類が増え、5波ごとに大型が混じる。ゴールの波は、大型が3種そろう
const BIGS = ['bigslime', 'bigocto', 'bigsnail'];
export function waveFoes(n, rand = Math.random) {
  const pool = ['slime', 'octo'];
  if (n >= 3) pool.push('squid', 'crab', 'star');
  if (n >= 5) pool.push('snail', 'jelly', 'urchin');
  if (n >= 7) pool.push('flyfish', 'puffer');
  if (n >= 9) pool.push('seahorse', 'clione');
  const goal = n === GOAL_WAVE, count = goal ? 5 : Math.min(3 + Math.floor(n * 0.7), 12);
  const list = Array.from({ length: count }, () => pool[Math.floor(rand() * pool.length)]);
  if (goal) return [...BIGS, ...list];
  if (isStep(n)) list.push(BIGS[(n / STEP_WAVE - 1) % 3]);
  return list;
}
// 4波目から、敵の体力は波ごとに1割、受ける傷は8％ずつ増す（延長戦は、いつかは必ず押し切られる）
export const waveTough = (n) => 1.1 ** Math.max(0, n - 3);
export const waveHurt = (n) => 1.08 ** Math.max(0, n - 3);

// ゴールしたか。d は1人分の記録か、全員を合わせた記録（save.js の whole）。
// 印は、終えた話と同じ cleared に入れる（記録の形は変わらない）。ゴールができる前（0.23.9 まで）に、ゴールの波より先まで進んだ記録は、ゴールした物と見なす（記録は書きかえない）
export const goalDone = (d) => !!(d.cleared.survival || (d.best.survival && d.best.survival.wave > GOAL_WAVE));
// うでだめしの一覧の、行に添える文。まだ遊んでいなければ ''
export const survivalNote = (d) => { const b = d.best.survival; return b && b.wave ? `${goalDone(d) ? 'ゴール済　' : ''}最高 第${b.wave}波` : ''; };
