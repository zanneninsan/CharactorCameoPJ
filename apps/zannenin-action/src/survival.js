// 生き残り戦の決まり（波の中身・ゴールの波・区切りの波・ゴールしたかの見分け）。2026-12-27 にゴールを追加（ユーザー指定：「死ぬ以外の終わり方が欲しい」）。
// 数字・名前・文はすべて仮。ここは計算だけ（ほかのファイルを読まない。records.js からも play.js からも使うので、輪にならないように）。
// 流れ（敵を出す・クリアの演出・記録）は play.js と play/outcome.js、画面は survival-show.js、記録は records.js の recordSurvival。
//
// 2026-12-28（ユーザー指定）：第5波のあとは、倒し切らなくても時間で次の波が来る（遅いと押しつぶされる）。5波ごとに確認が出て、そこで切り上げた人だけがガチャのチケットをもらえる（波が伸びるほど多い）。やられたら0枚。経験値は少なめ。
//
// ゴールの波を倒し切ると「生き残った！」。そこで終えるか、果ての無い延長戦へ進むかを選ぶ。難しさで波の数は変えない
// （記録は難しさをまたいで1つなので、同じ「第15波」が、どの人にも同じ意味になるように。苦手な人は「やさしい」で届く）。
export const GOAL_WAVE = 15;
export const STEP_WAVE = 5; // この数ごとに「第N波 突破！」と差し入れ。そのあと「つづける／ここで 切り上げる」の確認

// ゴールまで、あと何波（ゴールの波に着いたら 0）
export const goalLeft = (wave) => Math.max(0, GOAL_WAVE - wave);
export const isStep = (wave) => wave > 0 && wave % STEP_WAVE === 0;
// つぎへ進んでよい、残りの敵の数。波が進むと、前の波が少し残っているうちに次が来る。区切りの波とゴールの波は、倒し切るまで来ない
export const leftOk = (wave) => (isStep(wave) || wave === GOAL_WAVE ? 0 : Math.min(3, Math.floor(wave / 6)));

// 時間で次の波が来るまでの秒。0 なら、時間では来ない（第5波までと、区切りの波。区切りは、倒し切った所でひと息つけるように）。
// ふつうに倒し切る時間（自動操作で、間の2秒も入れて8〜18秒）と同じか少し長い所から始めて、波ごとに短くする
export const TIMED_FROM = 5;
export const waveSec = (wave) => (wave <= TIMED_FROM || isStep(wave) ? 0 : Math.max(12, 18 - 0.4 * (wave - TIMED_FROM - 1)));
// 同時に出ている敵の上限（重さと、画面の見やすさのため）。次の波を足すとこれを超える間は、時間が切れても待つ
export const FOE_MAX = 36;
// 区切りの波で切り上げたときの、チケットの枚数：1・2・3・4・5…。やられた・ポーズでやめたときは0枚
export const stepTickets = (wave) => (isStep(wave) ? wave / STEP_WAVE : 0);
// そのうち、SURE_TIER の段（0から数えて2＝大満足）いじょうが確定で出る枚数：第15波で1、第20波で2、第25波で3…。いちばん上の段の出やすさは、ふつうの1回と同じまま（gacha.js の rollPrize）
export const SURE_TIER = 2;
export const stepSure = (wave) => (isStep(wave) ? Math.max(0, wave / STEP_WAVE - 2) : 0);
// 経験値の倍率（敵とアイテムの両方）。ここでレベル上げをさせないため。自動操作で、1分あたりが、同じレベルで話を回すときの半分ほど（README「生き残り戦」の表）
export const EXP_RATE = 0.35;
// 敵が落とす金貨の倍率。1分あたりが、話の2倍ほどになって、金貨かせぎの場所になっていたため
export const COIN_RATE = 0.5;

// その波の敵の並び。波が進むと、数と種類が増え、5波ごとに大型が混じる。ゴールの波は、大型が3種そろう
const BIGS = ['bigslime', 'bigocto', 'bigsnail'];
export const waveSize = (n) => (n === GOAL_WAVE ? 5 + BIGS.length : Math.min(3 + Math.floor(n * 0.7), 12) + (isStep(n) ? 1 : 0));
export function waveFoes(n, rand = Math.random) {
  const pool = ['slime', 'octo'];
  if (n >= 3) pool.push('squid', 'crab', 'star');
  if (n >= 5) pool.push('snail', 'jelly', 'urchin');
  if (n >= 7) pool.push('flyfish', 'puffer');
  if (n >= 9) pool.push('seahorse', 'clione');
  const goal = n === GOAL_WAVE, count = waveSize(n) - (goal ? BIGS.length : (isStep(n) ? 1 : 0));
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
