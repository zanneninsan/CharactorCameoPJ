// うでだめしの画面。文言はすべて仮。
import { assets, drawFrame } from '../assets.js';
import { BODY } from '../fonts.js';
import { createMenu, padEdge } from '../ui.js';
import { save, whole } from '../save.js';
import { MODE_POWER } from '../balance.js';
import { GOAL_WAVE, survivalNote } from '../survival.js';
import { bestNote, shortNote } from '../records.js';
import { rushLevel, survivalLevel, dailyLevel, dailySeed, randomLevel, specialLevel, SPECIAL_PAR, special2Level, SPECIAL2_PAR } from '../levels.js';
import { playerScale, idleFrame, lookReady, loadLook, menuFit, drawMenuStand } from '../player-look.js';
import { currentChar, charById } from '../characters.js';
import { createAhead } from '../char-queue.js';
import { TRICKS } from '../trick-levels.js';
import { backdrop, heading, wrapText } from '../ui/screen.js';
import { W } from '../level.js';
import { fmtTime } from '../playtime.js';

// 立ち絵の左の限り：相手と向かい合うとき（一覧の右端 813 の手前まで）と、1人のとき（下の説明の文が長いので、もう少し右）
const DUEL_LEFT = 824, SOLO_LEFT = 902;

// うでだめし（ボス連戦・生き残り戦）。
export function createChallengeScene(app) {
  let menu = null;
  const NOTES = [
    '4体のボスと、順に戦う。あいだの通路で回復できる。\nランクと最速が残る。',
    `敵の波をしのぐ。第${GOAL_WAVE}波を倒し切れば ゴール。そのあとは延長戦。\n5波ごとに、切り上げてガチャのチケットをもらうか、つづけるかを選ぶ。やられると 0枚。`,
    'その日だけのステージ。日付が変わると、形も敵も入れ替わる。\nきょうのランクと最速が残る。',
    '入るたびに形が変わるステージ。記録は残らない。\n「もう一度」なら、同じ形でやり直せる。',
    'ゲストのエリセ・ヴーガと、ライブハウスで1対1。相手は、こちらと同じ技を使う。\n体力が減ると覚醒して、動きが変わる。ランクと最速が残る。',
    'ゲストの夜桜はなびと、夜の屋上で1対1。間合いを取って、カードと花火で攻めてくる。\n扇のカードは戻ってくる。花火のあとは、火の粉が残る。ランクと最速が残る。',
    '長めの、変わった作りのステージ。崩れる床だらけ、上下に長い塔、\n玉をうって解く部屋。1本ごとに、ランクと最速が残る。',
    '',
  ];
  // スペシャルステージ：相手（ゲスト）と、メニューの何行めか。相手の絵は、画面を開いただけでは読まない（README「うでだめしで読む、相手の絵」）。
  // その行にとどまったら立ち姿だけを読み、選んだら残りを読んで、そろったらそのまま始める。形はキャラクターの画面（createCharsScene）と同じ
  const SPECIALS = [
    { ix: 4, guest: charById('erise'), label: 'スペシャル　対バン！エリセ・ヴーガ', id: 'special1', level: specialLevel, par: SPECIAL_PAR },
    { ix: 5, guest: charById('hanabi'), label: 'スペシャル　対戦！夜桜はなび', id: 'special2', level: special2Level, par: SPECIAL2_PAR, ambient: 'none' },
  ];
  const HOLD = 0.15, ahead = createAhead(); // とどまったと見なす秒数は、char-queue.js と同じ
  let loadNote = '', t = 0, at = -1, held = 0;
  let pend = null; // 選んだあとに待っている相手 { sp, state：''（読んでいる）・'ok'・'bad' }。待つ間にカーソルを動かす・「戻る」で、とりやめ
  const special = () => SPECIALS.find((sp) => sp.ix === menu.index);
  const FAIL = '相手の絵を読み込めなかった。通信を確かめて、もう一度。';
  const start = (sp) => app.go('play', { level: sp.level(), from: 'challenge', stageId: sp.id, par: sp.par, ambient: sp.ambient, onExit: () => app.go('challenge') });
  const giveUp = (text = '') => { pend = null; loadNote = text; };
  const leave = () => { if (pend) giveUp(); else app.go('home'); };
  function decide(sp) {
    const { key } = sp.guest;
    if (pend && pend.sp === sp) return;
    if (assets.charReady(key)) { start(sp); return; }
    const mine = pend = { sp, state: '' };
    if (menu.index !== at) { at = menu.index; held = 0; } // 行に触れずに いきなり選んだとき（クリック・タップ）。ここで合わせないと、読めなかった知らせが peek で消える
    loadNote = ''; ahead.stop();
    assets.loadChar(key).catch(() => false).then((ok) => { mine.state = ok ? 'ok' : 'bad'; });
  }
  // 相手の行にとどまったら、立ち姿を読む。立ち姿が出たあとも とどまっていたら、選ぶ前から少しずつ読んでおく
  function peek(dt) {
    const sp = special(), c = sp && sp.guest;
    if (menu.index !== at) { at = menu.index; held = 0; loadNote = ''; } else if (c && held < HOLD) {
      held += dt;
      if (held >= HOLD) loadLook(c).then((ok) => { if (!ok && app.sceneName === 'challenge' && special() === sp) loadNote = FAIL; });
    }
    ahead.look(c && lookReady(c) && !assets.charReady(c.key) ? c.key : '', dt, () => [...assets.charJobs(c.key).run, () => assets.loadChar(c.key)]);
  }
  let shownSeed = 0;
  // メニューを組む。日替わりの表示は、組んだ時点の日付のもの（shownSeed）。
  function build() {
      const noted = (note) => ({ sub: note || 'まだ', subShort: shortNote(note) });
      const tricksOf = (d) => TRICKS.filter((t) => d.best[t.id]).length;
      const tricksSub = () => { const n = tricksOf(save.data), all = tricksOf(whole(save.data)); return `${n} / ${TRICKS.length}${all > n ? `（全員で ${all}）` : ''}`; };
      const rankTime = (b) => `${b.rank ? `ランク${b.rank}　` : ''}${fmtTime(b.time)}`; // 成績は、いまのキャラの物。無ければ、ほかのキャラの物（records.js の bestNote）
      // 日替わりの道：きょうの種の記録だけを見せる（前の日の記録は、きょう終えたときに入れ替わる）
      const seed = dailySeed(), days = save.data.total.daily || 0;
      shownSeed = seed;
      const bd = bestNote('daily', rankTime, (b) => !!b && b.seed === seed);
      const back = () => app.go('challenge');
      const items = [
        { label: 'ボス連戦', ...noted(bestNote('rush', rankTime)), onPick: () => app.go('play', { level: rushLevel(), from: 'challenge', stageId: 'rush', onExit: back }) },
        { label: '生き残り戦', ...noted(survivalNote(save.data) || (survivalNote(whole(save.data)) && `ほかのキャラで　${survivalNote(whole(save.data))}`)), onPick: () => app.go('play', { level: survivalLevel(), from: 'survival', bgm: 'survival', onExit: back }) },
        { label: '日替わりの道', sub: bd ? `きょう　${bd}` : `きょうは まだ${days ? `（これまで ${days}日）` : ''}`, subShort: bd ? shortNote(bd) : '', onPick: () => {
          // ステージと種は、選んだ時点の日付から一緒に決める（画面を開いたまま日付が変わっても、きょうの道に入る）
          const d = new Date();
          app.go('play', { level: dailyLevel(d), from: 'challenge', stageId: 'daily', seed: dailySeed(d), onExit: back });
        } },
        { label: '気まぐれの道', sub: '入るたびに変わる', onPick: () => app.go('play', { level: randomLevel(Math.floor(Math.random() * 2147483647)), from: 'challenge', power: MODE_POWER.random, onExit: back }) },
        ...SPECIALS.map((sp) => ({ label: sp.label, ...noted(bestNote(sp.id, rankTime)), onPick: () => decide(sp) })),
        { label: 'からくりステージ', sub: tricksSub(), onPick: () => app.go('tricks') },
        { label: 'もどる', onPick: () => app.go('home') },
      ];
      // 行が多いので、行を上へ寄せて、高さも行の数に合わせて詰める（下の説明の文と、スマホの十字キーに重ならないように）
      menu = createMenu(app, items, { x: 90, y: 124, w: 720, lineH: Math.min(53, Math.floor(378 / items.length)), onCancel: leave });
  }
  return {
    quick: true,
    enter(p) { build(); if (p && p.at) menu.index = Math.max(0, menu.items.findIndex((i) => i.label === p.at)); app.audio.bgm('title'); giveUp(); t = 0; at = -1; },
    get waiting() { return pend; }, // 検査用
    // まだ読みはじめていない分は、捨てる
    exit() { pend = null; ahead.stop(); },
    update(dt) {
      t += dt;
      // 画面を開いたまま日付が変わったら、日替わりの表示を作り直す（選んでいる行はそのまま）
      if (dailySeed() !== shownSeed) { const i = menu.index; build(); menu.index = i; }
      if (pend) {
        if (special() !== pend.sp) giveUp();
        else if (pend.state === 'ok') { start(pend.sp); return; }
        else if (pend.state === 'bad') { giveUp(FAIL); app.audio.sfx('ui_cancel'); }
      } else peek(dt);
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'うでだめし', `レベル ${save.data.lv}`);
      menu.draw(g);
      g.fillStyle = '#fff3c4'; g.font = `700 19px ${BODY}`; g.textAlign = 'left';
      const sp = special(), wait = sp && (pend ? '相手の絵を読み込み中… そろったら、このまま進みます' : loadNote);
      // 説明の文は、横持ちのスマホで移動スティックに掛かるときは、その分だけ右へ寄せる（2行そろえて）
      const nx = Math.max(96, Math.round(padEdge(app, 512, 568)));
      if (wait) g.fillStyle = '#ffd84a';
      // 立ち絵の手前まで。1割までのはみ出しは字を詰め、それより長い行は折り返す
      const room = (sp ? DUEL_LEFT : SOLO_LEFT) - 10 - nx;
      (wait || NOTES[menu.index] || '').split('\n').flatMap((ln) => (g.measureText(ln).width > room * 1.1 ? wrapText(g, ln, room) : [ln])).forEach((ln, i) => g.fillText(ln, nx, 530 + i * 30, room));
      const C = currentChar(assets);
      if (sp) {
        // スペシャルステージを選んでいる間は、相手と向かい合わせに立たせる
        const GUEST = sp.guest;
        drawMenuStand(g, C, 'p-special', 7, { x: 930, y: 660, zoom: 2.1, left: DUEL_LEFT, top: 106 });
        if (lookReady(GUEST)) { const f = idleFrame(GUEST, t); drawFrame(g, GUEST.key + f.sheet, f.frame, 1150, 660, playerScale(f.sheet, GUEST, f.frame) * 2.1 * menuFit(GUEST), true); }
        else if (!loadNote) { g.fillStyle = '#fff3c4'; g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.fillText('読み込み中…', 1150, 420); g.textAlign = 'left'; }
      } else drawMenuStand(g, C, 'p-special', 7, { x: 1040, y: 660, zoom: 2.4, left: SOLO_LEFT, top: 106, right: W - 16 });
    },
  };
}
