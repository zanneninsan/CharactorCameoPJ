// ものがたりの話を始めるときに渡す値と、最後の話の絵の読みこみだけ。話を始める口は、prologue.js の startStory。
// 話えらび・結果・ホームが使う。ここから、画面のファイル（src/scenes/ など）は読みこまない（互いに読みこむ輪になる）。
import { assets } from './assets.js';
import { STAGES, stageLevel, stagePar } from './levels.js';
import { hiddenChar } from './characters.js';

// ものがたりの話を始めるときに、遊びの画面へ渡す物。back：やめたとき・終えたときの戻り先（話えらび。ホームのカードから始めた回は、ホーム）
export const storyParams = (app, id, back = 'select') => ({ level: stageLevel(id), from: 'story', stageId: id, par: stagePar(id), back, onExit: () => app.go(back) });
// 第一章のラスボス（うーぱ）の絵は、第十八話まで来てから読む（はじめから読むには大きいので）。間に合わなければ、boss-upa.js が読む
export const nearLast = (firstOpen) => firstOpen < 0 || firstOpen >= STAGES.length - 2;
export function loadLastBoss() { const c = hiddenChar('upa'); if (c && !assets.charReady(c.key)) assets.loadChar(c.key); }
