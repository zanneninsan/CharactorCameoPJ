// デバッグのメニュー（題名の「設定」と、ポーズの両方で、同じ物を使う）。効き目の中身は debug.js。README の「デバッグ」。
//   openDebug(host)：いちばん上の段を開く。
//   host：{ app, show(rows, onCancel, at), close(), world, resume(), clear(), refresh() }
//     show    … 行を並べて出す（at：カーソルを置く行の番号）
//     close   … デバッグを閉じて、元のメニューへ戻る
//     world   … ポーズから開いたとき、遊んでいる舞台（題名からなら無い）
//     resume  … ポーズを解く　　clear … クリアの演出を始める（どちらもポーズのときだけ）
//     refresh … 記録が変わった（題名の達成率などを数え直す）
import { debug, DEBUG_ITEMS, warpTo, bossSpot, goalSpot, spotBefore } from './debug.js';
import { save, skillsOf, LV_MAX } from './save.js';
import { cloud } from './cloud.js';
import { assets } from './assets.js';
import { TILE, normalizeLevel } from './level.js';
import { STAGES, stageLevel, stagePar, trainingLevel, rushLevel, survivalLevel, dailyLevel, dailySeed, specialLevel, SPECIAL_PAR, special2Level, SPECIAL2_PAR } from './levels.js';
import { CHARACTERS, charById, colorOf } from './characters.js';
import { GOAL_WAVE } from './survival.js';
import { MEDALS, DEX, dexCount, sealCount, storyTotal, sealTotal, medalCount, storiesOf } from './records.js';
import { FEATS, featCount } from './feats.js';
import { RIVALS, metCount, rivalStage, setRivals } from './dex-rivals.js';
import { GAUGE_MAX } from './player.js';
import { nextDiff } from './quickmenu.js';
import { tutorialFlag } from './tutorial-flag.js';
import { startStory } from './prologue.js';
import { TRICKS, trickParams } from './trick-levels.js';
import { ALL_STAGES } from './chapters.js';
import { hasTale } from './prologue-lines.js';
import { ownedPrizes, rollPrize, ownedCount } from './gacha.js';
import { lockOf } from './gacha-lock.js';
import { RARITY, PRIZES, needFill } from './gacha-prizes.js';
import { typeOf } from './gacha-types.js';
import { fmtPlay, HOUR } from './playtime.js';
import { trouble } from './trouble.js';

// メニューの置き方（幅が要るので、ふつうの設定より広い）。y と maxRows は呼ぶ側で決める
export const DEBUG_MENU = { w: 640, lineH: 44, nav: 'side' };

// ---- 行き先（tools/test-helper.js の startS・startSpecial も、これを使う） ----
export const storyParams = (id, onExit) => ({ level: stageLevel(id), from: 'story', stageId: id, par: stagePar(id), onExit });
// 話のボスの絵が、ほかの話と別に読む物なら、ここに書く（入る前に読んでおく。値：絵の接頭辞）
const STORY_GUEST = { s19: 'upa/' };
// スペシャルステージの相手の絵は、入る前に読んでおく（guest：絵の接頭辞）
export const SPECIAL = {
  1: { name: '対バン！エリセ・ヴーガ', guest: 'erise/', params: (onExit) => ({ level: specialLevel(), from: 'challenge', stageId: 'special1', par: SPECIAL_PAR, onExit }) },
  2: { name: '対戦！夜桜はなび', guest: 'hanabi/', params: (onExit) => ({ level: special2Level(), from: 'challenge', stageId: 'special2', par: SPECIAL2_PAR, ambient: 'none', onExit }) },
};

// ---- 書きかえ（どれも save.data を書きかえるだけ。保存は debug.write がする） ----
// いま選んでいるキャラに、技と強化をぜんぶ授ける
export function learnAll() { for (const s of mySkills()) save.learn(s.id, s.max); }
// 技の数を決める。全キャラ共通の技（二段跳び）を外すときは、全キャラから外す（1人でも持っていると、全員が使えるため）
function setSkill(sk, n) {
  if (n > 0) { save.learn(sk.id, n); return; }
  delete save.data.skills[sk.id];
  if (sk.shared) for (const g of Object.values(save.data.grow)) delete g.skills[sk.id];
}
let keepExp = false; // レベルを変えたとき、経験値をそのままにするか（false：0 へ戻す）
function setLevel(n) {
  const d = save.data;
  d.lv = Math.max(1, Math.min(LV_MAX, Math.round(n)));
  d.exp = keepExp ? Math.min(d.exp, save.expNext() - 1) : 0;
}
const rivalLow = () => Math.min(...RIVALS.map((r) => rivalStage(r.id, save.data)));
const MEDIA = () => PRIZES.filter((p) => typeOf(p).play);
const each = (list, v) => Object.fromEntries(list.map((x) => [x.id, v]));
// 「そろえる／消す」を行き来する物。have・all：いまの数と全部の数
const SETS = [
  // 話のクリア・からくりの記録・エンディング・金の印は、いま選んでいるキャラの物（ほかのキャラは「キャラ別の記録」の段で）
  { name: '話のクリア', mine: true, have: () => ALL_STAGES.filter((s) => save.data.cleared[s.id]).length, all: () => storyTotal(),
    fill: () => { Object.assign(save.data.cleared, each(ALL_STAGES, true)); },
    drop: () => { for (const s of ALL_STAGES) { delete save.data.cleared[s.id]; delete save.data.best[s.id]; } } },
  { name: 'からくりステージの記録', mine: true, have: () => TRICKS.filter((t) => save.data.best[t.id]).length, all: () => TRICKS.length,
    fill: () => { for (const t of TRICKS) save.data.best[t.id] ??= { time: t.par, maxCombo: 0, rank: 'B' }; }, drop: () => { for (const t of TRICKS) { delete save.data.best[t.id]; delete save.data.cleared[t.id]; } } },
  { name: '金の印', mine: true, have: () => sealCount(), all: () => sealTotal(), fill: () => { Object.assign(save.data.seals, each(ALL_STAGES, 7)); }, drop: () => { save.data.seals = {}; } },
  { name: '図鑑', have: () => dexCount(), all: () => DEX.length, fill: () => { for (const e of DEX) save.data.dex[e.id] = save.data.dex[e.id] || 1; }, drop: () => { for (const e of DEX) delete save.data.dex[e.id]; } },
  { name: '称号', have: () => medalCount(), all: () => MEDALS.length, fill: () => { Object.assign(save.data.medals, each(MEDALS, true)); }, drop: () => { save.data.medals = {}; } },
  { name: 'このキャラの実績（色ちがい）', have: () => featCount(me().id), all: () => FEATS.length,
    fill: () => { save.data.feats[me().id] = { st: each(ALL_STAGES, true), kills: 300, combo: 30, boss: 1, s: true, nd: true, hard: true, sp: true }; },
    drop: () => { delete save.data.feats[me().id]; delete save.data.colors[me().id]; } },
  { name: 'ガチャのコレクション', have: () => ownedPrizes(), all: () => PRIZES.length, // 条件は満たさない（錠つきの見え方を確かめられる）
    fill: () => { for (const p of PRIZES) save.data.gacha.got[p.id] = ownedCount(p.id) || 1; }, drop: () => { save.data.gacha.got = {}; save.data.gacha.bought = {}; } },
  // ムービーと曲：見るための条件（対バンを始めた・変身を見た など）も満たした記録にする。数えるのは、持っていて、見られる物。消すのは、持っている印だけ
  { name: 'ガチャのムービーと曲', have: () => MEDIA().filter((p) => ownedCount(p.id) && !lockOf(p)).length, all: () => MEDIA().length,
    fill: () => { for (const p of MEDIA()) { needFill(p.need, save.data); save.data.gacha.got[p.id] = ownedCount(p.id) || 1; } }, drop: () => { for (const p of MEDIA()) delete save.data.gacha.got[p.id]; } },
];
const me = () => charById(save.data.char);
const mySkills = () => skillsOf(me()); // いまのキャラの技と強化（キャラだけの強化も）

let from = 'start'; // 行き先で、どこから始めるか
let opening = false; // 行き先から話を始めるとき、話の頭に出る物（小話・博士など。prologue.js の OPENERS と、変身のムービー）を流すか
const FROM = { start: 'はじめから', boss: 'ボスの手前', goal: 'ゴールの手前' };

export function openDebug(host) {
  const { app } = host, w = host.world;
  const back = (page, at) => ({ label: 'もどる', onPick: () => page(at) });
  // 段を出す。cur：カーソルを置く行の番号
  const show = (rows, up, cur = 0) => host.show(rows, up, Math.max(0, Math.min(rows.length - 1, cur)));
  // 記録を書きかえ、舞台・題名の表示を合わせて、同じ段を出し直す
  const write = (fn, page, cur) => {
    debug.write(fn);
    if (w) { w.atk = save.atk(); const p = w.player, k = p.hp / p.maxHp; p.maxHp = save.maxHp(); if (!p.dead) p.hp = Math.max(1, Math.round(p.maxHp * k)); }
    host.refresh?.();
    page(cur);
  };
  // はい／いいえ（「やめる」が先頭）。何が起きるかは、えらぶ行に書く
  const ask = (yes, note, fn, page, cur) => show([
    { label: 'やめる', onPick: () => page(cur) },
    { label: yes, sub: note, onPick: fn },
  ], () => page(cur), 0);
  // 絵を読み終わるまで待つ。その間に離れていたら、何もしない。back：待たずに戻る先（無ければ、待つしかない）
  const loading = (text, wait, fn, back) => {
    const rows = [...(back ? [{ label: 'もどる', onPick: back }] : []), { label: text, disabled: true }];
    host.show(rows, back, 0);
    wait.then((ok) => { if (host.showing(rows)) fn(ok); }, () => { if (host.showing(rows)) fn(false); });
  };

  const summary = (group) => DEBUG_ITEMS.filter((it) => it.group === group && debug.get(it.id) !== it.opts[0][0]).map((it) => it.mark(debug.get(it.id)).replace(/（.*）/, '')).join('・') || '切';

  function root(cur = 0) {
    const rows = [
      { label: 'もどる', onPick: () => host.close() },
      ...(w && !w.tut ? [{ label: 'いまの話', sub: 'クリア・ゲームオーバー・飛ぶ', onPick: () => now() }] : []),
      { label: '強さ', sub: summary('power'), onPick: () => items('power') },
      { label: 'レベルと技', sub: `${me().name}　レベル ${save.data.lv}`, onPick: () => growth() },
      { label: '記録と解放', sub: `金貨 ${save.data.coins}`, onPick: () => records() },
      { label: '行き先', sub: '話・ボス・スペシャル・画面', onPick: () => goto() },
      { label: '画面の確認', sub: summary('view'), onPick: () => items('view') },
      { label: 'エラーの記録', sub: `${trouble.total}回`, onPick: () => troubles() },
      ...(!w ? [{ label: '記録の控え', sub: debug.backup() ? `${stamp()} の控えあり` : 'まだ無い', onPick: () => backup() }] : []),
      { label: '効いている項目を ぜんぶ切る', sub: `${debug.marks().length}つ`, onPick: () => { debug.allOff(); root(i('効いて')); } },
      { label: 'デバッグの行を隠す', sub: '項目もぜんぶ切る', onPick: () => { debug.show(false); host.close(); } },
    ];
    const i = (head) => rows.findIndex((r) => r.label.startsWith(head));
    show(rows, () => host.close(), typeof cur === 'string' ? i(cur) : cur);
  }
  const up = (label) => () => root(label);

  // 強さ・画面の確認：項目の一覧（DEBUG_ITEMS）を、そのまま並べる
  function items(group) {
    const name = group === 'power' ? '強さ' : '画面の確認';
    show([
      back(root, name),
      ...DEBUG_ITEMS.filter((it) => it.group === group).map((it) => ({ label: debug.label(it.id), sub: it.note, onPick: (r) => { debug.next(it.id); r.label = debug.label(it.id); } })),
    ], up(name));
  }

  // エラーの記録：遊ぶ人が送る「報告用の情報」と同じ物を見る・コピーする。わざと起こして、知らせの画面と立て直しを見る（ポーズから選ぶと、ポーズを解いてから起こす）
  function troubles() {
    const cause = (n) => () => { if (w) host.resume(); trouble.fakes = n; };
    show([
      back(root, 'エラーの記録'),
      { label: '報告用の情報を 見る', sub: `${trouble.total}回　${trouble.list.length}種類`, onPick: () => app.showTrouble('view') },
      { label: 'わざと 1回だけ 起こす', sub: '知らせは出ない', onPick: cause(1) },
      { label: 'わざと 続けて起こす', sub: '知らせ → タイトルへ', onPick: cause(200) },
      { label: 'わざと 戻っても続ける', sub: '2度めの知らせ', onPick: cause(Infinity) },
    ], up('エラーの記録'));
  }

  function growth(cur = 0) {
    const set = (n) => (r) => { void r; write(() => setLevel(typeof n === 'function' ? n(save.data.lv) : n), growth, at()); };
    let rows = [];
    const at = () => pos;
    let pos = cur;
    const row = (label, sub, onPick) => { const n = rows.length; rows.push({ label, sub, onPick: (r) => { pos = n; onPick(r); } }); };
    rows.push(back(root, 'レベルと技'));
    row('レベルを 1 へ戻す', `いま ${save.data.lv}`, set(1));
    row('レベル ＋1', `いま ${save.data.lv}`, set((v) => v + 1));
    row('レベル −1', `いま ${save.data.lv}`, set((v) => v - 1));
    row('レベルを えらぶ', '5 きざみ', () => levels());
    row(`レベルを 最大（${LV_MAX}）へ`, `いま ${save.data.lv}`, set(LV_MAX));
    row(`レベルを変えたら経験値は：${keepExp ? 'そのまま' : '0へ'}`, '', () => { keepExp = !keepExp; growth(pos); });
    row('経験値を つぎのレベルの直前に', `いま ${save.data.exp} / ${save.expNext()}`, () => write(() => { save.data.exp = save.expNext() - 1; }, growth, pos));
    const all = mySkills(), got = all.filter((s) => save.skill(s.id) >= s.max).length;
    row('技と強化を ぜんぶ授ける', `${got} / ${all.length}`, () => write(learnAll, growth, pos));
    row('技と強化を ぜんぶ外す', '二段跳びは全キャラから', () => write(() => { for (const s of all) setSkill(s, 0); }, growth, pos));
    row('技と強化を 1つずつ', '', () => skills());
    show(rows, up('レベルと技'), cur);
  }
  function levels() {
    const list = []; for (let n = 5; n <= LV_MAX; n += 5) list.push(n);
    show([back(growth, 4), ...list.map((n) => ({ label: `レベル ${n}`, onPick: () => write(() => setLevel(n), growth, 4) }))], () => growth(4));
  }
  function skills(cur = 0) {
    show([back(growth, 10), ...mySkills().map((s, n) => ({
      label: `${s.name}：${s.max > 1 ? `${save.skill(s.id)} / ${s.max}` : (save.skill(s.id) ? 'あり' : 'なし')}`, sub: s.shared ? '全キャラ共通' : '',
      onPick: () => write(() => setSkill(s, (save.skill(s.id) + 1) % (s.max + 1)), skills, n + 1),
    }))], () => growth(10), cur);
  }

  function records(cur = 0) {
    const coin = (n) => (() => { save.data.coins = n == null ? 0 : save.data.coins + n; });
    const rows = [
      back(root, '記録と解放'),
      { label: '金貨 ＋100', sub: `いま ${save.data.coins}`, onPick: () => write(coin(100), records, 1) },
      { label: '金貨 ＋1000', sub: `いま ${save.data.coins}`, onPick: () => write(coin(1000), records, 2) },
      { label: '金貨を 0 に', sub: `いま ${save.data.coins}`, onPick: () => write(coin(null), records, 3) },
      { label: 'ガチャチケ ＋10', sub: `いま ${save.data.gacha.tickets}枚`, onPick: () => write(() => { save.data.gacha.tickets += 10; }, records, 4) },
      { label: 'ガチャチケを 0 に', sub: `いま ${save.data.gacha.tickets}枚`, onPick: () => write(() => { save.data.gacha.tickets = 0; }, records, 5) },
    ];
    for (const s of SETS) {
      const n = rows.length, have = s.have(), all = s.all();
      rows.push({ label: `${s.name}：${have >= all ? '消す' : 'そろえる'}`, sub: `${s.mine ? 'このキャラ　' : ''}${have} / ${all}`, onPick: () => write(have >= all ? s.drop : s.fill, records, n) });
    }
    const n = rows.length;
    rows.push(
      { label: `操作のおけいこ：${tutorialFlag.done ? 'まだに戻す' : '済みにする'}`, sub: tutorialFlag.done ? 'いま 済み' : 'いま まだ', onPick: () => { if (tutorialFlag.done) tutorialFlag.clear(); else tutorialFlag.mark('skip'); records(n); } },
      { label: `ザンネーン博士：${save.data.doctor ? 'まだに戻す' : '会ったことにする'}`, sub: save.data.doctor ? 'いま 会った' : 'いま まだ', onPick: () => { const v = !save.data.doctor; write(() => { save.data.doctor = v; }, records, n + 1); } },
      // 話えらびの「エンディング」の行は、この印か、最後の話のクリアで出る
      { label: `エンディング：${save.data.ending ? 'まだに戻す' : '見たことにする'}`, sub: `このキャラ　いま ${save.data.ending ? '見た' : 'まだ'}`, onPick: () => { const v = !save.data.ending; write(() => { save.data.ending = v; }, records, n + 2); } },
      // 図鑑の相手役：まだ → 会った → 勝った → まだ（いちばん進んでいない1人に合わせて、全員をそろえて進める）
      { label: `図鑑の相手役：${['会ったことにする', '勝ったことにする', 'まだに戻す'][rivalLow()]}`, sub: `会った ${metCount(save.data)} / ${RIVALS.length}`, onPick: () => { const v = (rivalLow() + 1) % 3; write(() => setRivals(v, save.data), records, n + 3); } },
    );
    // キャラごとの成績と金の印（data.by。2026-12-27）
    const m = rows.length;
    rows.push({ label: 'キャラ別の記録', sub: `${CHARACTERS.filter((ch) => storiesOf(ch.id)).length}人に クリアあり`, onPick: () => byChar() });
    rows.push({ label: 'キャラごとになった知らせを もう一度', sub: 'つぎにホームへ来たとき', onPick: () => write(() => { save.data.told = save.heir(); save.data.moved = save.heir() || me().id; }, records, m + 1) });
    // 分ける前の記録の控え（はじめて引きついだときの物）。絵を読み直すので、題名・ホームからだけ
    if (!w) rows.push({ label: 'キャラごとに分ける前の記録へ戻す', sub: save.hasBefore() ? '引きつぎも やり直す' : '控えが無い', disabled: !save.hasBefore(),
      onPick: () => ask('分ける前の記録へ戻す', 'いまの記録は消える', () => putBack(() => { let ok = false; debug.write(() => { ok = save.restoreBefore(); }); return ok; }, () => records(m + 2)), records, m + 2) });
    // プレイ時間（称号の「1時間」などを試す）。＋1時間は、いまのキャラの分にも足す
    const p = rows.length, id = me().id, now = `いま ${fmtPlay(save.data.time.all)}`;
    rows.push({ label: 'プレイ時間 ＋1時間', sub: now, onPick: () => write(() => { const t = save.data.time; t.all += HOUR; t.by[id] = (t.by[id] || 0) + HOUR; }, records, p) });
    rows.push({ label: 'プレイ時間を 0 に', sub: now, onPick: () => write(() => { save.data.time = { all: 0, by: {} }; }, records, p + 1) });
    // 登場のムービー（変身）を見た印。持っているキャラを選んでいるときだけ（第一話は、印によらず毎回流れる）
    const c = me(), seen = save.data.entry[c.id] === true, k = rows.length;
    if (c.entry) rows.push({ label: `変身のムービー：${seen ? 'まだに戻す' : '見たことにする'}`, sub: seen ? 'いま 見た' : 'いま まだ', onPick: () => write(() => { if (seen) delete save.data.entry[c.id]; else save.data.entry[c.id] = true; }, records, k) });
    // 更新のお知らせ：公開用に組んだ物でだけ動く。押すと、本当の版を確かめに行く（同じ版なら、お知らせは消える）
    const Z = typeof window !== 'undefined' ? window.__za : null;
    if (!w && Z && Z.build) rows.push({ label: '更新のお知らせを 出してみる', sub: '題名・ホーム', onPick: () => { Z.latest = { build: '0000000', v: '9.9.9' }; app.update.sync(); records(rows.length - 1); } });
    show(rows, up('記録と解放'), cur);
  }

  // キャラ別の記録：だれが、どこまで終えて、金の印をいくつ持っているか。えらぶと、そのキャラの分だけを足す・消す
  function byChar(cur = 0) {
    show([back(records, 'キャラ別の記録'), ...CHARACTERS.map((c, i) => ({ label: `${c.name}${c.id === me().id ? '（いま）' : ''}`,
      sub: `話 ${storiesOf(c.id)}/${storyTotal()}　金の印 ${sealCount(save.runOf(c.id))}/${sealTotal()}`, onPick: () => oneChar(c, i + 1) }))], () => records(), cur);
  }
  function oneChar(c, from, cur = 0) {
    const r = save.runOf(c.id), n = storiesOf(c.id), seals = sealCount(r), page = (at) => oneChar(c, from, at);
    // 書くときは、入れ物が無ければ作る（save.data.by に、このキャラの欄を置く）
    const put = (fn, at) => () => write(() => { const box = save.runOf(c.id); fn(box); save.data.by[c.id] = box; }, page, at);
    show([
      { label: 'もどる', onPick: () => byChar(from) },
      { label: '第三話まで 終えたことにする', sub: `${c.name}　いま ${n} / ${storyTotal()}`, onPick: put((b) => { Object.assign(b.cleared, each(STAGES.slice(0, 3), true)); }, 1) },
      { label: `話のクリア：${n >= storyTotal() ? '消す' : 'そろえる'}`, sub: `いま ${n} / ${storyTotal()}`, onPick: put((b) => { if (n < storyTotal()) Object.assign(b.cleared, each(ALL_STAGES, true)); else for (const s of ALL_STAGES) { delete b.cleared[s.id]; delete b.best[s.id]; } }, 2) },
      { label: `金の印：${seals >= sealTotal() ? '消す' : 'そろえる'}`, sub: `いま ${seals} / ${sealTotal()}`, onPick: put((b) => { b.seals = seals >= sealTotal() ? {} : each(ALL_STAGES, 7); }, 3) },
      { label: `エンディング：${r.ending ? 'まだに戻す' : '見たことにする'}`, sub: r.ending ? 'いま 見た' : 'いま まだ', onPick: put((b) => { b.ending = !r.ending; }, 4) },
      { label: 'このキャラの記録を すべて消す', sub: '成績・金の印・エンディング', onPick: () => ask(`${c.name}の記録を消す`, 'レベルと技は残る', () => write(() => { delete save.data.by[c.id]; }, page, 5), page, 5) },
    ], () => byChar(from), cur);
  }

  // 話の前の小話だけを見る（いま選んでいるキャラで。終わったらホームへ）
  function tales() {
    const home = () => app.go('home', { open: 'settings', at: 'デバッグ' });
    const out = () => goto('小話だけ');
    show([{ label: 'もどる', onPick: out }, ...STAGES.filter((s) => hasTale(s.id)).map((s) => ({ label: stageLevel(s.id).name, sub: '小話', onPick: () => app.go('prologue', { stageId: s.id, onExit: home }) }))], out, 0);
  }

  // 行き先。ここから始めた回は、記録しない（params.debug）
  function goto(cur = 0) {
    const home = () => app.go('home', { open: 'settings', at: 'デバッグ' });
    const play = (params, level = params.level) => {
      let startAt = null;
      if (from !== 'start') { const lv = normalizeLevel(level); startAt = (from === 'boss' && bossSpot(lv)) || (from === 'goal' && goalSpot(lv)) || null; }
      startStory(app, params.stageId, { ...params, debug: true, skipOpening: !opening, ...(startAt ? { startAt } : {}) });
    };
    // 相手の絵を読んでから始める（guest：絵の接頭辞。無ければ、すぐ始める）
    const meet = (guest, start) => {
      if (!guest || assets.charReady(guest)) { start(); return; }
      loading('相手の絵を読み込んでいる…', assets.loadChar(guest), (ok) => { if (ok) start(); else { app.audio.sfx('ui_cancel'); goto(); } }, () => goto());
    };
    const special = (k) => () => meet(SPECIAL[k].guest, () => play(SPECIAL[k].params(home)));
    const d = new Date();
    const rows = [
      back(root, '行き先'),
      { label: `難しさ：${save.diff().name}`, onPick: (r) => { debug.write(nextDiff, true); r.label = `難しさ：${save.diff().name}`; } },
      { label: `始める所：${FROM[from]}`, sub: '無い話は、はじめから', onPick: (r) => { const k = Object.keys(FROM); from = k[(k.indexOf(from) + 1) % k.length]; r.label = `始める所：${FROM[from]}`; } },
      { label: `話の前の小話・博士・変身：${opening ? '流す' : '飛ばす'}`, onPick: (r) => { opening = !opening; r.label = `話の前の小話・博士・変身：${opening ? '流す' : '飛ばす'}`; } },
      ...ALL_STAGES.map((s) => { const lv = stageLevel(s.id); return { label: lv.name, sub: lv.ents.some((e) => e.t.startsWith('boss')) ? 'ボス' : '', onPick: () => meet(STORY_GUEST[s.id], () => play(storyParams(s.id, home), lv)) }; }),
      { label: 'ボス連戦', onPick: () => play({ level: rushLevel(), from: 'challenge', stageId: 'rush', onExit: home }) },
      { label: '生き残り戦', onPick: () => play({ level: survivalLevel(), from: 'survival', bgm: 'survival', onExit: home }) },
      { label: '生き残り戦　ゴールの手前', sub: `第${GOAL_WAVE - 1}波から`, onPick: () => play({ level: survivalLevel(), from: 'survival', bgm: 'survival', startWave: GOAL_WAVE - 1, onExit: home }) },
      { label: '日替わりの道', onPick: () => play({ level: dailyLevel(d), from: 'challenge', stageId: 'daily', seed: dailySeed(d), onExit: home }) },
      { label: `スペシャル　${SPECIAL[1].name}`, onPick: special(1) },
      { label: `スペシャル　${SPECIAL[2].name}`, onPick: special(2) },
      ...TRICKS.map((t) => ({ label: `からくり　${t.name}`, onPick: () => { const p = trickParams(t, home); play(p, p.level); } })),
      { label: '修行場', onPick: () => play({ level: trainingLevel(), from: 'training', onExit: home }) },
      { label: '小話だけ見る', sub: '画面', onPick: () => tales() },
      { label: 'ザンネーン博士', sub: '画面', onPick: () => app.go('doctor', { keep: false, onExit: home }) },
      { label: 'エンディング', sub: '画面', onPick: () => app.go('ending', { back: 'home', keep: false }) },
      { label: 'ガチャの演出', sub: 'レア度を選ぶ', onPick: () => gacha() },
    ];
    show(rows, up('行き先'), typeof cur === 'string' ? rows.findIndex((r) => r.label.startsWith(cur)) : cur);
  }

  // ガチャの演出だけを見る。チケットは減らず、出た物も記録しない（99：行き先の、いちばん下の行へ戻る）
  function gacha() {
    const see = (list) => () => {
      const results = list.map((p) => ({ id: p.id, isNew: !ownedCount(p.id), dup: ownedCount(p.id) > 0, coins: ownedCount(p.id) ? RARITY[p.r].coins : 0 }));
      app.go('gacha', { results, dbg: true, next: () => app.go('home', { open: 'settings', at: 'デバッグ' }) });
    };
    show([
      back(goto, 99),
      ...RARITY.map((q, r) => ({ q, list: PRIZES.filter((p) => p.r === r) })).filter((x) => x.list.length)
        .map((x) => ({ label: `1回：${x.q.name}`, sub: '記録しない', onPick: () => see([rollPrize(x.list)])() })),
      { label: '10回まとめて', sub: '記録しない', onPick: () => see(Array.from({ length: 10 }, () => rollPrize()))() },
    ], () => goto(99));
  }

  // いまの話（ポーズから）。どれも、押した回は記録しない
  function now() {
    const p = w.player, act = (fn) => () => { debug.taint(w); host.resume(); w.entry?.skip(); fn(); };
    const jump = (s) => (s ? act(() => { warpTo(w, s.x, s.y + 1); w.lastSafe = { x: p.x, y: p.y }; }) : null);
    const boss = w.bosses.find((b) => !b.dead), cp = w.props.filter((q) => q.t === 'checkpoint' && q.x > p.x + TILE).sort((a, b) => a.x - b.x)[0];
    const live = !p.dead && !w.cleared && !w.over;
    // 対バンは曲の変わり目（体力の半分・4分の1）を、うーぱは段階の境・再生・大技（hpFloor）を飛びこえない
    const low = (k) => act(() => { for (const b of w.bosses) if (!b.dead) b.hp = Math.min(b.hp, Math.max(1, b.hpFloor || 0, Math.round(b.maxHp * (w.live && w.live.phase < 3 ? Math.max(k, w.live.phase < 2 ? 0.5 : 0.25) : k)))); });
    const row = (label, onPick, sub) => ({ label, sub, disabled: !live || !onPick, onPick });
    const bossJump = boss && jump(spotBefore(w.level, { x: Math.floor(boss.x / TILE), y: Math.round(boss.y / TILE) - 1 }, 12, 3));
    show([
      back(root, 'いまの話'),
      ...(w.training || w.survival ? [] : [row('クリアにする', act(() => host.clear()), '結果の画面へ')]),
      ...(w.training ? [] : [row('ゲームオーバーにする', act(() => { w.dbg.kill = true; }), w.survival ? '結果の画面へ' : '')]),
      row('ボスの手前へ飛ぶ', bossJump),
      row('ボスの体力を 残り1割に', boss && low(0.1)),
      row('ボスの体力を 残り1に', boss && low(0)),
      row('つぎの中間地点へ飛ぶ', cp && act(() => { p.x = cp.x; p.y = cp.y; p.vx = p.vy = 0; })),
      row('ゴールの手前へ飛ぶ', jump(goalSpot(w.level))),
      row('体力を 満タンに', act(() => { p.hp = p.maxHp; })),
      row('体力を 残り1割に', act(() => { p.hp = Math.max(1, Math.round(p.maxHp * 0.1)); }), 'あぶない時の表示'),
      row('ゲージを 満タンに', act(() => { p.gauge = GAUGE_MAX; })),
    ], up('いまの話'));
  }

  const stamp = () => { const b = debug.backup(), d = new Date(b && b.at); return Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : ''; };
  // 控えの記録へ戻す（go：戻す。だめなら false → fail へ）。戻したキャラ（色ちがい）の絵がまだ無いときは、読み終わるまで待つ（絵が無いまま始めると、残念院さんになるため）
  function putBack(go, fail) {
    if (!go()) { app.audio.sfx('ui_cancel'); fail(); return; }
    host.refresh?.();
    const c = me(), col = colorOf(c);
    if (assets.charReady(c.key) && (!col || assets.charReady(col.key))) { root(); return; }
    loading('キャラクターの絵を読み込んでいる…', Promise.all([assets.loadChar(c.key), col ? assets.loadSkin(col.key, c.key) : true]), () => root());
  }
  function backup(cur = 0) {
    const have = !!debug.backup();
    const restore = () => putBack(() => !cloud.revert(() => debug.restore()), backup);
    show([
      back(root, '記録の控え'),
      { label: 'デバッグ前へ戻す', sub: have ? `${stamp()} の記録へ` : '控えが無い', disabled: !have, onPick: () => ask(`${stamp()} の記録へ戻す`, 'いまの記録は消える', restore, backup, 1) },
      { label: 'いまの記録を 控える', sub: have ? '控えを置きかえる' : '', onPick: () => {
        const go = () => { debug.saveBackup(); backup(2); };
        if (have) ask('控えを いまの記録に置きかえる', '前の控えは消える', go, backup, 2); else go();
      } },
    ], up('記録の控え'), cur);
  }
  root();
}
