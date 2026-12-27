// 生き残り戦の画面（2026-12-27 追加。文・大きさ・置き場所は仮）。決まりは survival.js、流れは play.js と play/outcome.js。
//   drawSurvivalHud …… いまの波・のこり・ゴールまでの波・つぎの波までの秒、「第N波」の字、突破の字、ゴールの波の帯、「生き残った！」
//   createStepMenu …… 5波ごとの確認「つづける／ここで 切り上げる（チケット N枚）」。ゴールのあとも同じ形
import { W, H } from './level.js';
import { createMenu } from './ui.js';
import { DISP, BODY, tracking, outlined } from './fonts.js';
import { QUIET } from './result-show.js';
import { RARITY } from './gacha-prizes.js';
import { GOAL_WAVE, STEP_WAVE, SURE_TIER, goalLeft, leftOk, stepSure, stepTickets } from './survival.js';

export const PRAISE_SEC = 2.2; // 「突破！」を出しておく秒
export const BANNER_SEC = 1.8, GOAL_BANNER_SEC = 2.8; // 「第N波」の字、ゴールの波の帯
const fade = (t, life, a = 0.2, b = 0.3) => Math.max(0, Math.min(1, t / a, (life - t) / b));
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

export function drawSurvivalHud(g, w) {
  const sv = w.survival, cx = 870, left = goalLeft(sv.wave);
  const dy = w.dopa?.bannerOn ? 130 : 0; // ドパの大きな字が先に出ていたら、その下に出す（後から来るドパの字は、こちらが消えるまで待つ。dopa.js の bannerFree）
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `800 24px ${DISP}`; tracking(g, 4);
  outlined(g, sv.wave ? `第 ${sv.wave} 波　のこり ${w.enemies.filter((e) => !e.dead).length}` : 'まもなく 第 1 波', cx, 36, '#fff3c4', 5);
  g.font = `800 19px ${DISP}`; tracking(g, 2);
  // つぎの波までの秒：時間で来る波の間だけ（倒し切ったら、すぐ来るほうの秒）。残り5秒からは、白い字に赤いふち
  const next = w.cleared || sv.clock == null ? null : Math.ceil(w.enemies.length <= leftOk(sv.wave) ? Math.min(sv.clock, sv.wait) : sv.clock), soon = next != null && next <= 5;
  outlined(g, `${sv.extra ? '延長戦' : (sv.goal ? 'ゴール！' : (left ? `ゴールまで あと ${left} 波` : 'ゴールの波'))}${next == null ? '' : `　つぎの波まで ${next}`}`, cx, 63, soon ? '#fff' : (sv.extra || !left ? '#ffd84a' : '#bfe9ff'), 5, soon ? '#a3141f' : undefined);
  tracking(g, 0);
  if (!w.paused && !sv.menu) {
    if (w.cleared) {
      const k = Math.min(1, w.clearT / 0.25);
      g.globalAlpha = k; g.font = `800 ${Math.round(66 * (1.5 - 0.5 * k))}px ${DISP}`; tracking(g, 8); outlined(g, '生き残った！', W / 2 + 4, 190, '#ffd84a', 10); tracking(g, 0);
    } else if (sv.banner > 0 && sv.wave === GOAL_WAVE) {
      g.translate(0, dy);
      // ゴールの波：ボスの「警告」と同じ所に帯
      g.globalAlpha = fade(GOAL_BANNER_SEC - sv.banner, GOAL_BANNER_SEC, 0.25);
      g.fillStyle = 'rgba(122,20,30,0.8)'; g.fillRect(0, 226, W, 134);
      g.fillStyle = '#d4a72c'; g.fillRect(0, 226, W, 4); g.fillRect(0, 356, W, 4);
      g.font = `800 60px ${DISP}`; tracking(g, 8); outlined(g, `第 ${sv.wave} 波　ゴールの波`, W / 2 + 4, 296, '#fff', 8, '#3a0a10'); tracking(g, 0);
      g.font = `800 24px ${DISP}`; tracking(g, 4); outlined(g, 'ぜんぶ倒せば ゴール', W / 2 + 2, 338, '#ffd84a', 5, '#3a0a10'); tracking(g, 0);
    } else if (sv.banner > 0) {
      g.translate(0, dy);
      g.globalAlpha = fade(BANNER_SEC - sv.banner, BANNER_SEC);
      g.font = `800 76px ${DISP}`; tracking(g, 10); outlined(g, `第 ${sv.wave} 波`, W / 2, 250, '#ffd84a', 10); tracking(g, 0);
    } else if (sv.praise) {
      g.translate(0, dy);
      const t = sv.praise.t, pop = 1 + 0.35 * Math.max(0, 1 - t / 0.18);
      g.globalAlpha = fade(t, PRAISE_SEC, 0.1);
      g.font = `800 ${Math.round(68 * pop)}px ${DISP}`; tracking(g, 8); outlined(g, sv.praise.big, W / 2 + 4, 250, '#ffd84a', 10); tracking(g, 0);
      g.font = `800 26px ${DISP}`; tracking(g, 3); outlined(g, sv.praise.sub, W / 2 + 2, 296, '#fff3c4', 6); tracking(g, 0);
    }
  }
  g.restore();
}

// 5波ごとの確認（2026-12-28 ユーザー指定）。戦っていたときの連打で選ばれないよう、いちど手が止まってから受ける（結果の画面と同じ）。
// 「戻る」は、先頭の行（つづける）へ移るだけ（攻撃と同じキーなので、選ぶのには使わない）
export function createStepMenu(app, stats, { end, more }) {
  const goal = stats.wave === GOAL_WAVE, now = stepTickets(stats.wave), at = stats.wave + STEP_WAVE;
  const sure = (n) => (stepSure(n) ? `。うち ${stepSure(n)}枚は「${RARITY[SURE_TIER].name}」いじょう 確定` : '');
  const rows = [
    { label: 'つづける', sub: 'やられると チケットは もらえない', onPick: more },
    { label: `ここで 切り上げる（チケット ${now}枚）`, onPick: end },
  ];
  const menu = createMenu(app, rows, { x: W / 2 - 310, y: 420, w: 620, lineH: 66, onCancel: () => { menu.index = 0; } });
  const keys = ['ok', 'attack', 'cancel'];
  let t = 0, quiet = 0, ready = false;
  return {
    menu,
    get ready() { return ready; },
    update(dt, input) {
      t += dt;
      if (ready) { menu.update(input); return; }
      quiet = app.pointer.down || app.pointer.clicked || keys.some((k) => input.down(k) || input.pressed(k)) ? 0 : quiet + dt;
      ready = t > 0.5 && quiet >= QUIET;
    },
    draw(g) {
      const k = Math.min(1, t / 0.25);
      g.save();
      g.fillStyle = `rgba(8,6,12,${0.66 * k})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = k;
      g.fillStyle = 'rgba(21,18,23,0.94)'; g.beginPath(); g.roundRect(W / 2 - 360, 140, 720, 440, 14); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
      g.textAlign = 'center';
      g.font = `800 56px ${DISP}`; tracking(g, 8); outlined(g, goal ? '生き残った！' : `第 ${stats.wave} 波　突破！`, W / 2 + 4, 226, '#ffd84a', 8); tracking(g, 0);
      g.font = `800 26px ${DISP}`; tracking(g, 2); g.fillStyle = '#fff3c4'; g.fillText(`${goal ? `第${stats.wave}波まで しのいだ　` : ''}${time(stats.time)}`, W / 2, 276); tracking(g, 0);
      g.font = `700 21px ${BODY}`; g.fillStyle = '#bfe9ff';
      g.fillText(goal ? 'ゴールの記録は、もう のこした。ここから先は 延長戦。' : (stats.extra ? '延長戦は、どこまでも つづく。' : `ゴールまで あと ${goalLeft(stats.wave)} 波。`), W / 2, 318);
      g.fillStyle = '#fff3c4'; g.fillText(`いま 切り上げると　${now}枚${sure(stats.wave)}`, W / 2, 354);
      g.fillStyle = '#bfe9ff'; g.fillText(`第${at}波まで 行けば　${stepTickets(at)}枚${sure(at)}`, W / 2, 386);
      // 受けつけるまでは、行をうすく出す（押せない間が分かるように）
      if (!ready) g.globalAlpha = k * 0.45;
      menu.draw(g);
      g.restore();
    },
  };
}
