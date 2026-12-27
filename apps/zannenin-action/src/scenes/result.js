// 結果の画面。文言はすべて仮。
import { W, H } from '../level.js';
import { assets } from '../assets.js';
import { DISP, BODY, NUM, tracking, outlined, drawWord, wordSize } from '../fonts.js';
import { createMenu, padEdge, btnEdge } from '../ui.js';
import { nextDiff, DIFF_NOTE } from '../quickmenu.js';
import { save, DIFFS } from '../save.js';
import { goalLeft } from '../survival.js';
import { RANK_COLOR, RANK_FULL, COMBO_FULL } from '../records.js';
import { STAGES } from '../levels.js';
import { nextInChapter } from '../chapters.js';
import { currentChar } from '../characters.js';
import { say } from '../voice.js';
import { drawGachaNote, drawLostNote } from '../gacha-scene.js';
import { startStory } from '../prologue.js';
import { resultPlan, QUIET as RESULT_QUIET } from '../result-show.js';
import { createShare } from '../share.js';
import { cover } from '../ui/screen.js';
import { storyParams, loadLastBoss } from '../story-params.js';
import { fmtTime } from '../playtime.js';

// 成績の行（見出しと値）
function resultRows(s) {
  const rows = [['時間', fmtTime(s.time)], ['倒した数', s.kills], ['最大連撃', s.maxCombo], ['金貨', s.coins], s.wave != null ? ['進んだ波', s.wave] : ['やられた回数', s.deaths]];
  if (s.seals) rows.push(['金の印', `${s.seals.got} / ${s.seals.all}`]);
  return rows;
}

// 結果の画面。項目は1つずつ、音つきで出る（順番と音は src/result-show.js）。決定・攻撃・タップで、残りを一度に出せる。
export function createResultScene(app) {
  let menu = null, p = null, t = 0, bgmOn = false;
  // plan：出す順と音の表。cue：つぎに鳴らす音の番号。quiet：なにも押していない秒数。ready：メニューを使えるか（出そろって、手が止まってから）
  let plan = null, cue = 0, quiet = 0, ready = false;
  const share = createShare(app); // 「シェア」（src/share.js）
  const play = (c) => { if (c) for (const [name, opts] of c.play) app.audio.sfx(name, opts); };
  return {
    enter(params) {
      p = params; t = 0; bgmOn = false;
      plan = resultPlan(resultRows(p.stats).length, p.rec, !!p.gacha); cue = 0; quiet = 0; ready = false;
      say(currentChar(assets), 'result'); // 声：見出しの言葉
      const items = [];
      if (p.from === 'story') {
        const next = nextInChapter(p.stageId), last = p.stageId === STAGES[STAGES.length - 1].id;
        if (next && next.id === 's19') loadLastBoss();
        // 第一章の最後の話を終えたら、先頭に「エンディングへ」（第一章のエンディング。src/ending.js）
        if (last) items.push({ label: 'エンディングへ', onPick: () => app.go('ending', { back: 'select', keep: !(p.rec && p.rec.debug) }) }); // デバッグの記録しない回なら、見た印を付けない
        if (next) items.push({ label: 'つぎの話へ', onPick: () => startStory(app, next.id, storyParams(app, next.id, p.back)) });
        items.push({ label: '布教所（強化）', onPick: () => app.go('shop', { back: p.back || 'select' }) });
      }
      items.push({ label: 'もう一度', onPick: () => p.retry() });
      if (!(p.rec && p.rec.debug)) items.push({ label: 'シェア', sub: '結果を画像で', onPick: () => share.start() }); // デバッグの回は、よそへ見せない
      // 難しさは、この場で変えられる（つぎの挑戦から効く。ゲームオーバーの画面と同じ行）
      const diffLabel = () => `難しさ：${save.diff().name}`;
      items.push({ label: diffLabel(), sub: DIFF_NOTE[save.diff().id], onPick: (it) => { nextDiff(); it.label = diffLabel(); it.sub = DIFF_NOTE[save.diff().id]; } });
      items.push({ label: p.from === 'editor' ? 'エディタへ戻る' : 'もどる', onPick: () => (p.onExit ? p.onExit() : app.go('home')) });
      // 6行になるとき（ものがたり）は、下の内訳の帯に掛からないよう、少し上から始めて、行を詰める
      menu = createMenu(app, items, { x: 90, y: items.length > 4 ? 430 : 440, w: 420, lineH: items.length > 4 ? 41 : 58, cancelTo: items[items.length - 1].label });
    },
    exit() { share.reset(); },
    update(dt) {
      t += dt;
      if (ready) { if (share.open) share.update(app.input); else menu.update(app.input); }
      else {
        // 出している間：一押しで、残りを一度に出す（音は1回だけ）。出し切った一押しや連打が、そのままメニューの決定にならないよう、
        // 出そろったあと、いちど手が止まってから（RESULT_QUIET 秒）メニューを使えるようにする。
        const input = app.input, keys = ['ok', 'attack', 'cancel'];
        const press = app.pointer.clicked || keys.some((k) => input.pressed(k)), armed = quiet >= RESULT_QUIET;
        if (press || app.pointer.down || keys.some((k) => input.down(k))) quiet = 0; else quiet += dt;
        if (press && armed && t < plan.done) { play(plan.rush(t)); t = plan.done; cue = plan.cues.length; }
        for (; cue < plan.cues.length && t >= plan.cues[cue].at; cue += 1) play(plan.cues[cue]);
        if (t >= plan.done && quiet >= RESULT_QUIET) { ready = true; if (!(p.rec && p.rec.debug)) share.prepare(p); } // 渡す画像は、押される前に作っておく
      }
      // クリアの短い曲が鳴り終わるころに、題名画面の曲を流す（結果画面が無音にならないように）
      if (!bgmOn && t > 0.8 && app.sceneName === 'result') { bgmOn = true; app.audio.bgm(app.audio.hasBgm && app.audio.hasBgm('result') ? 'result' : 'title'); }
    },
    draw(g) {
      g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
      const C = currentChar(assets);
      const rimg = assets.img(`${C.key}result-clear`);
      cover(g, rimg || assets.img(`${C.key}cutin-ultimate`), 0.95, rimg ? 0 : 180, !!rimg);
      const grad = g.createLinearGradient(0, 0, W * 0.75, 0);
      grad.addColorStop(0, 'rgba(21,18,23,0.95)'); grad.addColorStop(0.7, 'rgba(21,18,23,0.6)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.textAlign = 'left';
      // 見出しの言葉はキャラごと。絵で持っている言葉（満足。）は絵で、無い言葉は書体で描く。
      const rw = C.fx.resultWord;
      if (wordSize(rw, 120)) { const pk = Math.min(1, t / 0.25); drawWord(g, rw, 74, 136 + (1 - pk) * -20, 120 * (1.3 - 0.3 * pk), 'left', pk); }
      else { g.font = `800 ${rw.length > 4 ? 56 : 72}px ${DISP}`; tracking(g, 3); outlined(g, rw, 86, 120, '#ffd84a', 8); tracking(g, 0); }
      g.fillStyle = '#fff3c4'; g.font = `800 28px ${DISP}`; tracking(g, 3); g.fillText(p.stats.goal ? `${p.stats.name}　生き残った！` : p.stats.name, 92, 180); tracking(g, 0);
      const s = p.stats;
      const rows = resultRows(s);
      const rowH = rows.length > 5 ? 34 : 38;
      // 横持ちのスマホで、下の行が移動スティックの上の端に掛かるときは、成績の表ごと右へ寄せる（ランクの字に届かない所まで）。
      // それでも掛かる行は、その行の見出しだけ、さらに右から書く
      const rowEdge = (i) => padEdge(app, 236 + i * rowH - 22, 236 + i * rowH + 10);
      const sx = Math.round(Math.min(64, Math.max(0, ...rows.map((_, i) => rowEdge(i) - 96))));
      rows.forEach((r, i) => {
        const at = plan.rowAt(i);
        if (t < at) return;
        const k = Math.min(1, (t - at) / 0.16); // 出た瞬間は、数字が金に光って、少し大きい
        const y = 236 + i * rowH, lx = Math.max(96 + sx, Math.round(rowEdge(i)));
        g.font = `800 22px ${DISP}`; g.fillStyle = '#d4a72c'; g.textAlign = 'left'; tracking(g, 2); g.fillText(r[0], lx, y); tracking(g, 0);
        g.fillStyle = 'rgba(212,167,44,0.35)'; g.fillRect(lx, y + 9, 470 + sx - lx, 1);
        g.font = `900 ${Math.round(28 + (1 - k) * 8)}px ${NUM}`; g.fillStyle = k < 1 ? '#ffd84a' : '#fff'; g.textAlign = 'right'; g.fillText(String(r[1]), 470 + sx, y + 1);
      });
      const rec = p.rec;
      if (rec && t >= plan.rank) {
        // ランク：大きな字が、ふくらんでから収まる
        const k = Math.min(1, (t - plan.rank) / 0.22), sc = 1.7 - 0.7 * k;
        g.save(); g.translate(600, 322); g.scale(sc, sc); g.globalAlpha = k;
        g.textAlign = 'center';
        g.font = `800 20px ${DISP}`; tracking(g, 4); outlined(g, 'ランク', 2, -92, '#fff3c4', 5); tracking(g, 0);
        g.font = `900 150px ${NUM}`; g.lineJoin = 'round';
        g.shadowColor = RANK_COLOR[rec.rank]; g.shadowBlur = 26 + Math.sin(t * 3) * 8;
        outlined(g, rec.rank, 0, 44, RANK_COLOR[rec.rank], 12);
        g.shadowBlur = 0;
        g.font = `800 20px ${NUM}`; outlined(g, rec.label || `${rec.score} 点`, 0, 82, '#fff', 5);
        g.restore();
        g.textAlign = 'center'; g.font = `800 18px ${DISP}`;
        const marks = [];
        if (p.stageId && rec.newBest) marks.push('最速を更新');
        if (s.wave != null) marks.push(...(s.goal ? [rec.newGoal ? 'はじめての ゴール！' : 'ゴール！', ...(s.extra ? ['延長戦'] : [])] : [goalLeft(s.wave) ? `ゴールまで あと${goalLeft(s.wave)}波` : 'ゴールの波で おしい！']), ...(rec.newBest && !rec.newGoal ? ['記録を更新'] : []));
        if (p.stageId && rec.newRank) marks.push('ランクを更新');
        if (s.diff && s.diff !== 'normal') marks.push((DIFFS.find((x) => x.id === s.diff) || {}).name || '');
        if (t >= plan.marks && marks.length) outlined(g, marks.join('　'), 600, 424, '#9dffb0', 5);
      }
      if (rec && rec.parts && t >= plan.marks) drawRankParts(g, s, rec, Math.min(1, (t - plan.marks) / 0.25));
      // 新しく取れたもの：色ちがいの解放、称号、キャラ別の実績（この順に、4件まで出す）
      const gains = rec ? [
        ...(rec.colors || []).map((c) => ({ name: `${c.label}カラー解放！` })),
        ...rec.medals,
        ...(rec.feats || []).map((f) => ({ name: `実績「${f.name}」` })),
      ] : [];
      if (gains.length && t >= plan.gains) {
        const k = Math.min(1, (t - plan.gains) / 0.25);
        const n = Math.min(4, gains.length), y0 = 452, hh = 46 + n * 34 + (gains.length > n ? 26 : 0);
        // 横持ちのスマホでは、メニューがスティックをよけて右へ寄る。箱もその右へずらし、右下のボタンの手前で幅を詰める
        const pl = menu.place(), x0 = Math.max(540, pl.mx + pl.mw + 14), bw = Math.min(330, Math.max(220, Math.round(btnEdge(app, y0, y0 + hh)) - 10 - x0));
        const title = rec.medals.length ? ((rec.feats || []).length ? '称号・実績を得た' : '称号を得た') : '実績を得た';
        g.save(); g.globalAlpha = k;
        g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(x0, y0, bw, hh);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x0, y0, bw, hh);
        g.textAlign = 'left'; g.font = `800 18px ${DISP}`; g.fillStyle = '#d4a72c'; tracking(g, 3); g.fillText(title, x0 + 18, y0 + 30); tracking(g, 0);
        for (let i = 0; i < n; i += 1) {
          const yy = y0 + 64 + i * 34;
          g.fillStyle = '#ffd84a'; g.fillRect(x0 + 24, yy - 19, 4, 22); g.fillRect(x0 + 17, yy - 13, 18, 4);
          g.font = `800 22px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText(gains[i].name, x0 + 46, yy, bw - 60);
        }
        if (gains.length > n) { g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(`ほか ${gains.length - n} 件`, x0 + 46, y0 + 60 + n * 34); }
        g.restore();
      }
      drawGachaNote(g, p.gacha, t - plan.gacha); // クリアのガチャで出た物（貯める設定なら、チケットの枚数）
      if (p.lost) drawLostNote(g, t - plan.done);
      if (t >= plan.done) menu.draw(g); // メニューは、出そろってから
      share.draw(g);
    },
  };
}

// 結果画面の、ランクの内訳（何点中の何点か）。S でないときは、いちばん点を落とした項目の「満点の取り方」を1行そえる。
// 内訳を出していなかったころは、どこで点を落としたのかが遊ぶ人に分からなかった（2026-12-21、第八話の報告）。
function drawRankParts(g, s, rec, k) {
  const pt = rec.parts;
  const rows = [
    ['hurt', '受けた傷', ''],
    ['lives', 'やられた回数', ''],
    ['fight', '戦い', Number.isFinite(s.foes) && s.foes > 0 ? `倒した ${s.foeKills}/${s.foes} 体・連撃 ${s.maxCombo}` : `連撃 ${s.maxCombo}`],
    ['time', '時間', `めやす ${fmtTime(s.par)}`],
  ];
  const TIPS = {
    hurt: '傷を受けないほど高い',
    lives: 'やられずに終えると満点',
    fight: `敵をすべて倒すか、連撃${COMBO_FULL}で満点`,
    time: 'めやすの時間以内で満点',
  };
  // いちばん点を落とした項目（同じなら上の行）
  let worst = null;
  for (const r of rows) { const lost = RANK_FULL[r[0]] - pt[r[0]]; if (lost > 0 && (!worst || lost > worst.lost)) worst = { id: r[0], name: r[1], lost }; }
  const tip = rec.rank !== 'S' && worst ? `${worst.name}：${TIPS[worst.id]}` : '';
  // 画面のいちばん下に、1行の帯で出す（右側はキャラクターの絵、中央は称号の枠が出るので、そこには重ねない）。
  // 字の並びを先に測り、帯の幅を超えるときは全体を縮める。
  const segs = [];
  rows.forEach((r, i) => {
    const full = RANK_FULL[r[0]], got = pt[r[0]];
    if (i) segs.push({ gap: 26 });
    segs.push({ text: r[1], font: `800 17px ${DISP}`, color: '#d4a72c' }, { gap: 9 });
    segs.push({ text: String(got), font: `900 23px ${NUM}`, color: got >= full ? '#fff' : '#ff9c8a' }, { gap: 3 });
    segs.push({ text: `/${full}`, font: `800 14px ${NUM}`, color: 'rgba(255,243,196,0.7)' });
    if (r[2]) segs.push({ gap: 7 }, { text: `（${r[2]}）`, font: `700 15px ${BODY}`, color: 'rgba(255,255,255,0.8)' });
  });
  if (tip) segs.push({ gap: 34 }, { text: tip, font: `700 16px ${BODY}`, color: '#9dffb0' });
  let total = 0;
  for (const sg of segs) { if (sg.gap) { total += sg.gap; continue; } g.font = sg.font; sg.w = g.measureText(sg.text).width; total += sg.w; }
  const y0 = 678, hh = 40, sc = Math.min(1, (W - 64) / total);
  g.save(); g.globalAlpha = k;
  g.fillStyle = 'rgba(21,18,23,0.84)'; g.fillRect(0, y0, W, hh);
  g.fillStyle = 'rgba(212,167,44,0.55)'; g.fillRect(0, y0, W, 1);
  g.translate(W / 2, y0 + 27); g.scale(sc, sc); g.textAlign = 'left';
  let x = -total / 2;
  for (const sg of segs) { if (sg.gap) { x += sg.gap; continue; } g.font = sg.font; g.fillStyle = sg.color; g.fillText(sg.text, x, 0); x += sg.w; }
  g.restore();
}
