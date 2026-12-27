// 遊ぶ画面の、勝ち負けの出口：生き残り戦の波とゴール、ゲームオーバー、クリアの結果。記録とガチャは、ここで書く（書く順番と回数を変えない）。
import { THEMES } from '../level.js';
import { parTime, recordClear, recordSurvival } from '../records.js';
import { gachaForClear, goResult } from '../gacha.js';
import { say } from '../voice.js';
import { startStory } from '../prologue.js';
import { GOAL_WAVE, goalLeft, waveFoes, waveTough, waveHurt } from '../survival.js'; // 生き残り戦の決まり
import { createGoalMenu } from '../survival-show.js';
import { T } from './const.js';

// play：いま遊んでいる物の窓口（world・params を、読むたびに play.js から取り直す。やり直しで中身が入れ替わるため、控えて持たない）
export function createOutcome(app, play, { syncMouse }) {
  // 生き残り戦の1波ぶんの敵を出す（並びと強さは survival.js）
  function spawnWave(n) {
    const w = play.world, p = w.player, level = w.level;
    const list = waveFoes(n), tough = waveTough(n);
    const x0 = 3 * T, x1 = (level.w - 3) * T;
    w.dmgScale = waveHurt(n);
    list.forEach((t, i) => {
      let x = x0;
      for (let k = 0; k < 8; k += 1) { x = x0 + Math.random() * (x1 - x0); if (Math.abs(x - p.x) > 260) break; }
      const flying = t === 'squid' || t === 'jelly' || t === 'flyfish' || t === 'puffer' || t === 'seahorse' || t === 'clione';
      // 飛ぶ敵は、その場に現れる。歩く敵は、画面の上から降ってくる。
      const e = w.spawnEnemy(t, x, flying ? w.survival.floorY : w.camY - 60 - i * 44);
      if (!e) return;
      e.hp = e.maxHp = Math.round(e.maxHp * tough);
      if (!flying) e.vy = 200;
      w.fx.ring(e.x, flying ? e.y - e.h / 2 : w.survival.floorY - 40, { r1: 110, life: 0.4 });
    });
    app.audio.sfx('wave');
    if (n === GOAL_WAVE) { app.audio.bgm('boss'); app.audio.sfx('boss_roar'); w.fx.shake(10, 0.6); say(p.char, 'boss'); w.say('boss', 7); } else w.say('boss', 2);
    // ときどき、回復とゲージの差し入れ
    if (n > 1 && n % 3 === 0) w.spawnItem('ramen', level.w * T / 2 - 60, w.camY - 20);
    if (n > 1 && n % 4 === 0) w.spawnItem('drink', level.w * T / 2 + 60, w.camY - 20);
  }
  // 差し入れ（区切りの波を抜けたとき・延長戦に入るとき）：回復とゲージを、自機の近くへ
  function treat() {
    const w = play.world, x = Math.max(4 * T, Math.min((w.level.w - 4) * T, w.player.x));
    w.spawnItem('ramen', x - 70, w.camY - 20); w.spawnItem('drink', x + 70, w.camY - 20);
  }
  // 区切りの波を倒し切った：「第N波 突破！」と差し入れ。次の波まで、少し長く間をとる
  function breakWave() {
    const w = play.world, sv = w.survival, p = w.player, left = goalLeft(sv.wave);
    sv.told = sv.wave; sv.wait = 3.0; sv.banner = 0; sv.praise = { big: `第 ${sv.wave} 波　突破！`, sub: sv.extra ? '差し入れ とどく' : `差し入れ とどく　ゴールまで あと ${left} 波`, t: 0 };
    w.dopa?.hush();
    app.audio.sfx('levelup'); app.audio.sfx('cheer', { vol: 0.7 });
    w.fx.flash('#fff3c4', 0.35, 0.4); w.fx.ring(p.x, p.y - 90, { r1: 260, life: 0.5, width: 14 });
    w.say('clear', 4);
    treat();
  }
  // ゴールの演出が済んだ：ここで記録とガチャを済ませてから、終えるか・延長戦かを選ぶ（選ぶ前や延長戦の途中で閉じても、失わない・二重にもらえない）
  function openGoal() {
    const w = play.world, sv = w.survival, stats = survivalStats();
    sv.kept = { stats, rec: recordSurvival(stats, !w.dbg), gacha: gachaForClear(play.params, true) };
    if (w.dbg) sv.kept.rec.debug = true;
    app.audio.bgm(app.audio.hasBgm('result') ? 'result' : 'title');
    sv.menu = createGoalMenu(app, stats, { end: () => finishSurvival(), more: goExtra });
    syncMouse();
  }
  // 延長戦：同じ広場で、つぎの波から。果てが無く、やられた所で終わり
  function goExtra() {
    const w = play.world, sv = w.survival;
    sv.menu = null; sv.extra = true; sv.wait = 3.0; sv.banner = 0; sv.praise = { big: '延長戦', sub: 'どこまで 行けるか', t: 0 };
    w.cleared = false; w.clearT = 0; w.clearCoins = 0; w.clearCoinsShown = false;
    w.player.resume(); w.dopa?.hush();
    app.audio.bgm(play.params.bgm || THEMES[w.level.theme].bgm); app.audio.sfx('wave');
    treat();
    syncMouse();
  }

  // 同じ話を、はじめからもう一度（結果・ゲームオーバー・ポーズ）。ものがたりなら、小話から始まる（src/prologue.js）
  const again = () => startStory(app, play.params.stageId, play.params);

  // 残機を使い切った：ゲームオーバーの画面へ。稼いだ経験値と金貨は、そのまま残る（その場で記録に入れてある）。
  function gameOver() {
    const w = play.world;
    const stats = { name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, diff: w.diff.id };
    app.go('gameover', { stats, from: play.params.from, stageId: play.params.stageId, back: play.params.back, onExit: play.params.onExit, retry: again });
  }

  const survivalStats = () => {
    const w = play.world, sv = w.survival;
    return {
      name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, deaths: w.player.dead ? 1 : 0, dmg: Math.round(w.dmgTaken),
      par: 0, bosses: [], diff: w.diff.id, wave: sv.wave, char: w.player.char.id, goal: sv.goal, extra: sv.extra,
    };
  };
  // 生き残り戦の終わり：やられた・ゴールして終えた・延長戦をやめた。ゴールのときに残した分（kept）は、二重に数えない
  function finishSurvival() {
    const w = play.world, kept = w.survival.kept, fresh = !kept || w.survival.extra;
    const stats = fresh ? survivalStats() : kept.stats;
    const rec = fresh ? recordSurvival(stats, !w.dbg, kept) : kept.rec; // w.dbg：デバッグの、記録しない回
    if (w.dbg) rec.debug = true;
    goResult(app, { stats, rec, gacha: kept && kept.gacha, from: 'survival', onExit: play.params.onExit, retry: () => app.go('play', play.params) });
  }

  function finish() {
    const w = play.world;
    const stats = {
      name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, deaths: w.deaths, dmg: Math.round(w.dmgTaken),
      par: play.params.par || parTime(w.level, w.bossCount), bosses: w.bossKilled.slice(), diff: w.diff.id, foes: w.foes, foeKills: Math.min(w.foes, w.foeKills),
      seals: w.seals.length ? { got: w.seals.filter((s) => s.got).length, all: w.seals.length } : null,
      seed: play.params.seed, char: w.player.char.id,
    };
    // ランク・最高記録・称号（ものがたりの話だけ記録に残す。自作ステージなどは、その場のランクだけ出す）
    const rec = recordClear((!w.dbg && play.params.stageId) || null, stats);
    if (w.dbg) rec.debug = true; // デバッグの、記録しない回
    // ガチャも、ここで引いて記録まで済ませる（見せるのは、結果画面へ進むとき。src/gacha.js の goResult）
    // 対バン：記録を確定してから、結果画面の前に、勝ったあとの掛け合いをはさむ（update が、終わったら結果画面へ移す）
    const result = { stats, rec, gacha: gachaForClear(play.params), from: play.params.from, stageId: play.params.stageId, back: play.params.back, onExit: play.params.onExit, retry: again };
    if (w.live) {
      w.afterLiveResult = result;
      w.live.begin(4);
    } else if (w.talk) {
      // 第一章のラスボス：同じく、勝ったあとの掛け合いをはさむ（upa-talk.js）
      w.afterLiveResult = result;
      w.talk.begin('after');
    } else goResult(app, result);
  }

  return { spawnWave, breakWave, openGoal, again, gameOver, finishSurvival, finish };
}
