// 結果の画面の「シェア」。結果のカード（画像）を作り、共有シートか、X の投稿画面へ渡す。2026-12-25 追加
// （ユーザー指定：「スクショ付きでSNSポストさせる方法ってあるんだっけ？ クリア画面とかをSNSポストさせたい」。カードの中身・文・タグは仮）。
//
// ガチャの結果のシェア（2026-12-27 追加。ユーザー指定：「ガチャ結果画面に、SNSでシェアをつけて」）も、同じ仕組み。中身を作る所（gachaShareData・drawGachaCard）と、入口（prepareGacha）だけが別。
//
// 流れ：結果が出そろったら prepare（カードを先に作っておく。ガチャは prepareGacha） → 行・ボタンを押したら start
//   指で使う端末で、画像を渡せる共有シートがあれば、すぐ開く。それ以外は、ゲームの中の小さなメニュー（画像をコピーして X を開く・画像を保存 ほか）。
// 決まり（README「結果をシェアする」）：
//   ・共有シート・コピー・別タブは、ブラウザが「人が押した直後」にしか許さない。1回開くと、その一押しは使い切られる。だから、1つの押しで1つだけ開く
//   ・指とボタンが離れてから開き（dialog.js の whenReleased）、開く前とあとに、押しっぱなしを忘れさせる（blur）
//   ・パッドの決定は「人が押した」に数えられないことがある。開けなければ、キーボードかタッチで押してもらう
import { W, H } from './level.js';
import { assets } from './assets.js';
import { DISP, BODY, NUM, tracking, outlined } from './fonts.js';
import { RANK_COLOR } from './records.js';
import { DIFFS } from './save.js';
import { VERSION } from './version.js';
import { currentChar } from './characters.js';
import { createMenu, btnEdge } from './ui.js';
import { whenReleased } from './dialog.js';
import { cloud } from './cloud.js';
import { RARITY, shareSecret } from './gacha-prizes.js';
import { typeOf } from './gacha-types.js';
import { GACHA_NAME, rareColor, rareFrame, stars, starsW } from './gacha-mark.js';

export const SHARE_URL = 'https://zanneninsan.github.io/CharactorCameoPJ/zannenin/action/';
export const SHARE_TAG = '#残念院さんACT'; // ユーザー決定（2026-12-27）。ACT は半角の大文字
export const CARD = { w: 1200, h: 675 };
// PC でも、使えるなら共有シートをすぐ開くか。いまは開かない（Windows の共有の窓に X が並ぶとは限らず、コピーの道へ行けなくなるため）
const SHEET_FIRST_ON_PC = false;
const OWN = ['editor', 'user', 'share']; // 自作・もらったステージ

const time = (s) => { const n = Math.max(0, Math.floor(s || 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

// カードと投稿の文に使う物を、結果の画面へ渡された物（params）から作る。画面にも出している物だけ（個人の情報は入れない）
// fanwork：権利の一言（キャラの定義の fanwork。公式の決まりで明記が要るゲストだけ）。カードと文の両方に入る
// id：アカウントID（ログイン中だけ。登録した順の番号で、人に見せる物。カードにだけ入れる）
export function shareData(p, charName, version = VERSION, fanwork = '', id = '') {
  const s = p.stats || {}, rec = p.rec || null, wave = s.wave != null;
  const full = String(s.name || '').trim(), cut = full.indexOf('　');
  const own = OWN.includes(p.from);
  // 名前は「第一話　下北沢の夕暮れ」の形なら、上の小さい字と題に分ける。自作は分けない
  let head = '', title = full || '名前のないステージ';
  if (own) head = '自作ステージ';
  else if (cut > 0 && full.slice(cut).trim()) { head = full.slice(0, cut); title = full.slice(cut).trim(); }
  const diff = DIFFS.find((x) => x.id === s.diff);
  const rows = wave ? [['進んだ波', String(s.wave)], ['時間', time(s.time)], ['倒した数', String(s.kills || 0)]]
    : [['時間', time(s.time)], ['倒した数', String(s.kills || 0)], ['最大連撃', String(s.maxCombo || 0)]];
  const rank = rec && rec.rank ? rec.rank : '';
  const name = (own ? title : full || title).replace(/\s+/g, ' ');
  const by = fanwork ? `（${fanwork}）` : '';
  const text = wave && s.goal ? `「${name}」を 生き残った！${s.extra ? `延長戦で 第${s.wave}波まで進んだ！` : ''}${rank ? `（${rank}ランク）` : ''}${by} ${SHARE_TAG}`
    : wave ? `「${name}」で 第${s.wave}波まで進んだ！${rank ? `（${rank}ランク）` : ''}${by} ${SHARE_TAG}`
    : `「${name}」を${rank ? ` ${rank} ランクで` : ''}クリア！${by} ${SHARE_TAG}`;
  return {
    head, title, rank, rows, text, char: charName, version, fanwork, id,
    point: rec ? rec.label || (rec.score != null ? `${rec.score} 点` : '') : '',
    diff: diff && diff.id !== 'normal' ? diff.name : '',
    file: `zannenin-action-${String(p.stageId || (wave ? 'survival' : 'stage')).replace(/[^\w-]/g, '')}${rank ? `-${rank}` : ''}.png`,
  };
}
// ガチャのカードと投稿の文に使う物。list：引いた物（[{ prize, isNew }]。引いた順）
// 条件つきの景品と、うーぱを描いた告知の絵は、絵も名前も入れない（SECRET。景品そのものを渡さないので、カードを描く側も出せない。段だけは出す）
// 先頭（top）は、いちばん上の段の1点。同じ段なら、伏せない物・はじめての物が先。残り（rest）は、小さく並べる
export const SECRET = 'ひみつの景品';
export function gachaShareData(list, version = VERSION, id = '') {
  const all = list.map(({ prize: p, isNew }) => (shareSecret(p) ? { p: null, r: p.r, name: SECRET, who: '', isNew: !!isNew } : { p, r: p.r, name: p.name, who: p.who, isNew: !!isNew }))
    .sort((a, b) => b.r - a.r || !!b.p - !!a.p || b.isNew - a.isNew);
  const [top, ...rest] = all, fanwork = [...new Set(all.map((x) => (x.p && x.p.data.note) || '').filter(Boolean))].join('・');
  const text = `「${GACHA_NAME}」${all.length > 1 ? `を ${all.length}回引いて、` : 'で '}${RARITY[top.r].name}「${top.name}」${top.who ? `（${top.who}）` : ''}が出た！${fanwork ? `（${fanwork}）` : ''} ${SHARE_TAG}`;
  return { heading: 'ガチャの結果をシェア', top, rest, n: all.length, fresh: all.filter((x) => x.isNew).length, text, version, fanwork, id, file: `zannenin-action-gacha${all.length > 1 ? `-${all.length}` : ''}.png` }; // ファイルの名前にも、景品の名前は入れない
}
// X の投稿画面。公式の資料にある形（https://docs.x.com/x-for-websites/post-button/guides/web-intent）。画像を渡す項目は無い
export const intentUrl = (d) => `https://x.com/intent/tweet?text=${encodeURIComponent(d.text)}&url=${encodeURIComponent(SHARE_URL)}`;

// 幅に入るように、字を行へ分ける（max 行。入りきらなければ、終わりを「…」にする。句読点・閉じかっこは、行の頭に来ないよう、前の行へ1字はみ出させる）
// keep：途中で分けない言葉（ハッシュタグ）。残りの幅に入らなければ、その前で行を替える
export function wrap(measure, text, width, max, keep = '') {
  const out = []; let line = '';
  const chars = [...text];
  const at = keep ? text.indexOf(keep) : -1, whole = at < 0 ? -1 : [...text.slice(0, at)].length;
  for (let i = 0; i < chars.length; i += 1) {
    if (i === whole && line.trim() && out.length < max - 1 && measure(line + keep) > width) { out.push(line.trimEnd()); line = ''; }
    if (line && measure(line + chars[i]) > width && !(out.length < max - 1 && '、。！？）」'.includes(chars[i]))) {
      if (out.length === max - 1) {
        while (line && measure(`${line}…`) > width) line = [...line].slice(0, -1).join('');
        return [...out, `${line}…`];
      }
      out.push(line.trimEnd()); line = chars[i].trim();
    } else line += chars[i];
  }
  return line ? [...out, line] : out;
}

// どのカードにも入る物：左上の題名ロゴと、下の帯
function cardLogo(g, logo, w) {
  if (logo) g.drawImage(logo, 40, 24, w, (w * logo.height) / logo.width);
  else { g.font = `800 34px ${DISP}`; outlined(g, '残念院さんアクション', 48, 100, '#ffd84a', 6); }
}
function cardFoot(g, d) {
  // 下の帯：公開先と、版の番号（と、明記の要るゲストの権利の一言）
  g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(0, 627, CARD.w, 48);
  g.fillStyle = '#d4a72c'; g.fillRect(0, 627, CARD.w, 2);
  g.font = `700 23px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(SHARE_URL.replace(/^https:\/\//, ''), 48, 659);
  g.textAlign = 'right'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText(`v${d.version}`, CARD.w - 28, 658);
  // 権利の一言（版の番号の左。公開先の字に届かない幅におさめる）
  if (d.fanwork) { g.font = `700 19px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(d.fanwork, CARD.w - 92, 658, 380); }
  g.textAlign = 'left';
}

// カードを描く（1200×675）。pic：そのキャラの結果の一枚絵（どれも左4割が空いている）。top：上をそろえて切る
export function drawCard(g, d, pic, logo, top = true) {
  const cw = CARD.w, ch = CARD.h;
  g.fillStyle = '#151217'; g.fillRect(0, 0, cw, ch);
  if (pic) { const k = Math.max(cw / pic.width, ch / pic.height), w = pic.width * k, h = pic.height * k; g.drawImage(pic, (cw - w) / 2, top ? 0 : (ch - h) / 2, w, h); }
  const grad = g.createLinearGradient(0, 0, cw * 0.62, 0);
  grad.addColorStop(0, 'rgba(21,18,23,0.9)'); grad.addColorStop(0.65, 'rgba(21,18,23,0.62)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
  g.fillStyle = grad; g.fillRect(0, 0, cw, ch);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  cardLogo(g, logo, 300);
  // 話の名前
  let y = 214;
  if (d.head) { g.font = `800 28px ${DISP}`; tracking(g, 3); outlined(g, d.head, 48, y, '#d4a72c', 5); tracking(g, 0); y += 50; } else y += 24;
  g.font = `800 46px ${DISP}`;
  let lines = wrap((t) => g.measureText(t).width, d.title, 520, 1);
  if (lines[0] !== d.title) { g.font = `800 30px ${DISP}`; lines = wrap((t) => g.measureText(t).width, d.title, 520, 2); y -= 10; }
  for (const l of lines) { outlined(g, l, 48, y, '#fff3c4', 7); y += 38; }
  // ランク（大きく）。ランクの無い結果では、「クリア」の字
  if (d.rank) {
    g.textAlign = 'center';
    g.font = `800 22px ${DISP}`; tracking(g, 4); outlined(g, 'ランク', 150, 352, '#fff3c4', 5); tracking(g, 0);
    g.save(); g.shadowColor = RANK_COLOR[d.rank]; g.shadowBlur = 34;
    g.font = `900 200px ${NUM}`; outlined(g, d.rank, 148, 516, RANK_COLOR[d.rank] || '#fff', 14); g.restore();
    g.font = `800 26px ${NUM}`; outlined(g, d.point, 148, 556, '#fff', 5);
  } else { g.textAlign = 'left'; g.font = `800 60px ${DISP}`; outlined(g, 'クリア', 60, 460, '#ffd84a', 9); }
  // おもな記録
  d.rows.forEach((r, i) => {
    const ry = 386 + i * 60;
    g.textAlign = 'left'; g.font = `800 27px ${DISP}`; tracking(g, 2); outlined(g, r[0], 274, ry, '#d4a72c', 6); tracking(g, 0);
    g.textAlign = 'right'; g.font = `900 42px ${NUM}`; outlined(g, r[1], 550, ry + 3, '#fff', 7);
    g.fillStyle = 'rgba(212,167,44,0.45)'; g.fillRect(274, ry + 15, 276, 1);
  });
  // キャラの名前と、難しさ（ふつうのときは出さない）
  g.textAlign = 'left'; g.font = `800 28px ${DISP}`; tracking(g, 1);
  outlined(g, d.char, 48, 606, '#fff3c4', 6);
  let nx = 48 + g.measureText(d.char).width + 20; tracking(g, 0);
  if (d.diff) {
    g.font = `800 20px ${DISP}`; const w = g.measureText(d.diff).width + 28, x = nx;
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.beginPath(); g.roundRect(x, 580, w, 34, 6); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffd84a'; g.fillText(d.diff, x + 14, 604); nx += w + 20;
  }
  // アカウントID（ログイン中だけ。下の帯に置くと、権利の一言と重なる）
  if (d.id) { g.font = `700 24px ${BODY}`; outlined(g, `ID ${d.id}`, nx, 605, '#ffd84a', 5); }
  cardFoot(g, d);
}

// ガチャのカードを描く（1200×675）。1点なら、左に字・右に大きな絵。何点もあるときは、左に大きな1点・右に残り（3×3 まで。入らない分は数）
const HUE = 3.4; // 虹の枠と字の色（動かないので、桃色から始まる所で止める）
function gachaArt(g, it, b, lw) {
  const p = it.p, ty = p && typeOf(p);
  g.save();
  g.shadowColor = rareColor(it.r, HUE); g.shadowBlur = 10 + it.r * 6; g.fillStyle = '#151217'; g.fillRect(b.x, b.y, b.w, b.h); g.shadowBlur = 0;
  if (p && lw > 5 && (ty.card || ty.ready(p))) (ty.card || ty.draw)(g, p, b, 0);
  else if (p && ty.thumbReady(p)) ty.thumb(g, p, b, true);
  else { // 伏せた景品と、絵が届かなかったとき：札だけ（名前は、横か下に出る）
    const bg = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); bg.addColorStop(0, '#4a1a2c'); bg.addColorStop(1, '#170b12'); g.fillStyle = bg; g.fillRect(b.x, b.y, b.w, b.h);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(b.h * 0.5)}px ${DISP}`; g.fillStyle = 'rgba(255,216,74,0.85)'; g.fillText('？', b.x + b.w / 2, b.y + b.h / 2);
  }
  g.restore();
  g.save(); rareFrame(g, b.x, b.y, b.w, b.h, it.r, HUE, lw); g.restore();
}
export function drawGachaCard(g, d, logo) {
  const cw = CARD.w, ch = CARD.h, it = d.top, color = rareColor(it.r, HUE), m = (t) => g.measureText(t).width;
  const bg = g.createRadialGradient(cw * 0.62, 330, 40, cw * 0.62, 330, 800);
  bg.addColorStop(0, ['#3a3350', '#1c4263', '#6b4a12', '#5a2a63'][it.r]); bg.addColorStop(0.55, '#26101c'); bg.addColorStop(1, '#0d070b');
  g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  cardLogo(g, logo, d.n > 1 ? 150 : 250);
  // 上の段：ガチャの名前と、引いた数。右端に、アカウントID（ログイン中だけ）
  const hx = d.n > 1 ? 214 : 452;
  g.font = `800 36px ${DISP}`; tracking(g, 2); outlined(g, GACHA_NAME, hx, 78, '#ffd84a', 6); const hw = m(GACHA_NAME); tracking(g, 0);
  if (d.n > 1) { g.font = `800 30px ${DISP}`; outlined(g, `${d.n}回${d.fresh ? `　はじめて ${d.fresh}` : ''}`, hx + hw + 24, 77, '#fff3c4', 5); }
  if (d.id) { g.textAlign = 'right'; g.font = `700 24px ${BODY}`; outlined(g, `ID ${d.id}`, 1160, 76, '#ffd84a', 5); g.textAlign = 'left'; }
  const fit = (t, w, big, small) => { g.font = `800 ${big}px ${DISP}`; const px = Math.max(small, Math.min(big, Math.floor((big * w) / Math.max(1, m(t))))); g.font = `800 ${px}px ${DISP}`; return px; }; // 幅に入る字の大きさ（書体も、その大きさにする）
  const size = it.p ? typeOf(it.p).size(it.p) : { w: 3, h: 2 };
  const tier = (x, y, s, px) => { stars(g, x + s, y - s * 0.8, s, it.r, HUE); g.font = `800 ${px}px ${DISP}`; outlined(g, RARITY[it.r].name, x + starsW(s, it.r) + 12, y, color, 6); };
  const fresh = (x, y) => { g.save(); g.translate(x, y); g.rotate(-0.06); g.font = `800 25px ${DISP}`; const w = m('はじめて！') + 28; g.fillStyle = '#ff5a7a'; g.beginPath(); g.roundRect(0, 0, w, 40, 8); g.fill(); g.fillStyle = '#fff'; g.fillText('はじめて！', 14, 29); g.restore(); };
  if (d.n === 1) {
    const k = Math.min(708 / size.w, 480 / size.h), w = size.w * k, h = size.h * k, b = { x: 806 - w / 2, y: 354 - h / 2, w, h };
    gachaArt(g, it, b, 8);
    if (it.isNew) fresh(b.x - 16, b.y - 16);
    tier(48, 262, 15, 32);
    // 名前：1行に入る大きさまで縮める。36 でも入らなければ、折る（言葉の途中で折れるのを、なるべく避ける）
    const px = fit(it.name, 372, 50, 36), lines = wrap(m, it.name, 372, 3);
    let y = 342; for (const l of lines) { outlined(g, l, 48, y, '#fff3c4', 8); y += px + 12; }
    if (it.who) { g.font = `700 25px ${BODY}`; for (const l of wrap(m, it.who, 372, 2)) { outlined(g, l, 48, y, '#d4a72c', 5); y += 34; } }
  } else {
    const k = Math.min(536 / size.w, 357 / size.h), w = size.w * k, h = size.h * k, b = { x: 316 - w / 2, y: 298 - h / 2, w, h };
    gachaArt(g, it, b, 7);
    tier(48, 522, 14, 30); if (it.isNew) fresh(48 + starsW(14, it.r) + 12 + m(RARITY[it.r].name) + 24, 498); // 絵の角に付けると、ロゴに掛かる
    fit(it.name, 536, 42, 28); outlined(g, wrap(m, it.name, 536, 1)[0], 48, 572, '#fff3c4', 7);
    if (it.who) { g.font = `700 23px ${BODY}`; outlined(g, wrap(m, it.who, 536, 1)[0], 48, 606, '#d4a72c', 5); }
    const more = d.rest.length > 9 ? d.rest.length - 8 : 0;
    d.rest.slice(0, more ? 8 : 9).forEach((q, i) => {
      const x = 616 + (i % 3) * 186, y = 120 + Math.floor(i / 3) * 166;
      gachaArt(g, q, { x, y, w: 172, h: 115 }, 4);
      stars(g, x + 12, y + 115, 8, q.r, HUE);
      fit(q.name, 172, 22, 16); outlined(g, wrap(m, q.name, 172, 1)[0], x, y + 147, '#fff3c4', 4);
    });
    if (more) { g.textAlign = 'center'; g.font = `800 32px ${DISP}`; outlined(g, `ほか ${more}`, 616 + 372 + 86, 120 + 332 + 68, '#fff3c4', 6); }
  }
  cardFoot(g, d);
}

// 画像つきで渡せる共有シートがあるか（カードができる前でも分かるように、空の PNG で確かめる）
const payload = (d, file) => ({ files: [file], text: d.text, url: SHARE_URL });
function canSheet(d) {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare(payload(d, new File([''], d.file, { type: 'image/png' })))); } catch { return false; }
}
const canCopy = () => !!(typeof ClipboardItem !== 'undefined' && navigator.clipboard && navigator.clipboard.write);
// 「人が押した直後」か。分からないブラウザでは true（開いてみて、だめなら例外で分かる）
export const pressedNow = () => !navigator.userActivation || navigator.userActivation.isActive;
// 押しっぱなしのキー・ボタンを忘れさせる（input.js・main.js が blur として受ける）
export const forget = () => window.dispatchEvent(new Event('blur'));
const coarse = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

const ART_WAIT = 4000; // カードに入れる絵を待つ上限（ミリ秒）。過ぎたら、届いている小さい絵か、札で作る
const NO_IMAGE = '画像を作れませんでした';
export const HINT_PRESS = 'キーボードか画面のタッチで、もう一度押してください';

// ほかのページを、別のタブで開く（図鑑の、キャラクターページの札）。決まりは上と同じ：離れるのを待ち、押しっぱなしを忘れさせてから、1つだけ。
// still：待っている間に画面が変わっていないか。返り値：開けなかったわけ（開けたら ''）
export async function openPage(url, still = () => true) {
  await whenReleased();
  if (!still()) return '';
  forget();
  const w = window.open(url, '_blank');
  if (!w) return pressedNow() ? 'ページを開けませんでした' : HINT_PRESS;
  try { w.opener = null; } catch { /* 別のサイトになっていれば、もう切れている */ }
  return '';
}

export function createShare(app) {
  // d：カードの中身。cv：カードの絵。file：PNG。menu：開いている小さなメニュー。seq：開くのを待っている間に、画面が変わったかを見る番号
  // noCopy：コピーを断られた（つぎの押しからは、コピーを試さずに X を開く）
  let d = null, cv = null, file = null, making = null, menu = null, msg = '', copied = false, noCopy = false, busy = false, seq = 0;
  const willCopy = () => canCopy() && !noCopy;

  // カードを描いて、PNG にする。paint(g)：描く。art：描く前に読む絵（あれば、届くまで待つ。待つのは ART_WAIT まで）
  function make(paint, art) {
    const mine = document.createElement('canvas'), at = d; mine.width = CARD.w; mine.height = CARD.h;
    const go = () => {
      if (at !== d) return null;
      cv = mine; paint(mine.getContext('2d'));
      return new Promise((ok) => mine.toBlob(ok, 'image/png')).then((b) => { if (at === d && b) file = new File([b], at.file, { type: 'image/png' }); });
    };
    return art ? Promise.race([art, new Promise((ok) => setTimeout(ok, ART_WAIT))]).then(go) : go();
  }
  function ready(data, paint, art) {
    d = data;
    try { making = Promise.resolve(make(paint, art)).catch((e) => console.warn('シェアの画像を作れません:', e)); } catch (e) { cv = null; making = null; console.warn('シェアの画像を作れません:', e); }
  }
  // 1つの押しで、1つだけ開く。指とボタンが離れるのを待ち、その間に画面が変わっていたら、何もしない
  async function once(fn) {
    if (busy) return;
    busy = true; const at = seq;
    try {
      await making; await whenReleased();
      if (at !== seq) return;
      forget();
      await fn(() => at === seq);
    } catch (e) { console.warn('シェア:', e); if (at === seq) say('うまく開けませんでした'); } finally { if (at === seq) busy = false; }
  }
  const say = (t) => { msg = t; if (!menu) openMenu(); };

  const sheet = async (still) => {
    if (!file) { say(NO_IMAGE); return; }
    if (!pressedNow()) { say(HINT_PRESS); return; }
    // 開いている間は待たない（閉じた知らせが届かない端末でも、メニューが使えなくならないように）
    navigator.share(payload(d, file)).then(() => forget(), (e) => {
      forget();
      // 取り消し・送り先なし（AbortError）と、もう開いている（InvalidStateError）は、何も言わない
      if (!still() || e.name === 'AbortError' || e.name === 'InvalidStateError') return;
      say(`共有の画面を開けませんでした。${e.name === 'NotAllowedError' ? HINT_PRESS : 'ほかの方法を選んでください'}`);
    });
  };
  function openX() {
    // noopener を付けると、開けても null が返って見分けられない。開いてから、つながりを切る
    const w = window.open(intentUrl(d), '_blank');
    if (!w) { say(pressedNow() ? 'X を開けませんでした。もう一度押してください' : HINT_PRESS); return; }
    try { w.opener = null; } catch { /* 別のサイトになっていれば、もう切れている */ }
    say(copied ? 'X の投稿の欄で、画像を貼り付けてください' : file ? '保存した画像を、X の投稿に付けてください' : `X を開きました。${NO_IMAGE}`);
  }
  const copyX = () => once(async (still) => {
    if (!copied && willCopy() && file) {
      if (!pressedNow()) { say(HINT_PRESS); return; }
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]); } catch (e) {
        console.warn('画像をコピーできません:', e);
        if (!still()) return;
        noCopy = true; relabel();
        say('画像をコピーできませんでした。「画像を保存」のあと、「X を開く」で投稿に付けてください');
        return;
      }
      if (!still()) return;
      copied = true; relabel();
    }
    openX();
  });
  const saveFile = () => once(async () => {
    if (!file) { say(NO_IMAGE); return; }
    const a = document.createElement('a'), u = URL.createObjectURL(file);
    a.href = u; a.download = d.file; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    say('画像の保存を始めました');
  });

  const xLabel = () => (copied ? 'X を開く（コピー済み）' : willCopy() ? '画像をコピーして X を開く' : 'X を開く');
  function relabel() { if (menu) { const it = menu.items.find((i) => i.x); if (it) it.label = xLabel(); } }
  function close() { menu = null; msg = ''; seq += 1; busy = false; }
  function openMenu() {
    const items = [{ label: xLabel(), x: true, onPick: copyX }, { label: '画像を保存', onPick: saveFile }];
    if (canSheet(d)) items.push({ label: 'ほかのアプリへ送る', onPick: () => once(sheet) });
    items.push({ label: 'やめる', onPick: close });
    menu = createMenu(app, items, { x: 70, y: 126, w: 470, lineH: 60, onCancel: close });
  }

  return {
    get open() { return !!menu; },
    get items() { return menu ? menu.items : []; }, // 点検（tools/share.test.mjs）用
    get note() { return msg; },
    // 結果が出そろって、メニューが使えるようになったときに呼ぶ。押してから作ると、「押した直後」を過ぎてしまうため、先に作っておく
    prepare(p) {
      this.reset();
      const C = currentChar(assets);
      const pic = assets.img(`${C.key}result-clear`);
      ready(shareData(p, C.name, VERSION, C.fanwork, cloud.id), (g) => drawCard(g, d, pic || assets.img(`${C.key}cutin-ultimate`), assets.img('logo-title'), !!pic));
    },
    // ガチャの結果が出そろったときに呼ぶ。list：引いた物（[{ prize, isNew }]）。大きく出す1点の絵は、ここで読む（まとめて引いたときは、小さい絵しか読んでいない）
    prepareGacha(list) {
      this.reset();
      const data = gachaShareData(list, VERSION, cloud.id), wait = [...data.rest.map((x) => x.p && typeOf(x.p).loadThumb(x.p)), data.top.p && typeOf(data.top.p).load(data.top.p), data.top.p && typeOf(data.top.p).loadThumb(data.top.p)];
      ready(data, (g) => drawGachaCard(g, data, assets.img('logo-title')), Promise.all(wait));
    },
    reset() { close(); d = null; cv = null; file = null; making = null; copied = false; noCopy = false; },
    start() {
      if (!d) return;
      if (!SHEET_FIRST_ON_PC && !coarse()) { openMenu(); return; }
      once((still) => { if (canSheet(d)) return sheet(still); openMenu(); return null; });
    },
    update(input) { if (menu) menu.update(input); },
    draw(g) {
      if (!menu) return;
      g.save();
      g.fillStyle = 'rgba(12,10,14,0.95)'; g.fillRect(0, 0, W, H);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#d4a72c'; g.fillRect(84, 70, 5, 36); g.fillRect(73, 80, 27, 5);
      g.font = `800 32px ${DISP}`; tracking(g, 4); g.fillStyle = '#ffd84a'; g.fillText(d.heading || '結果をシェア', 116, 90); tracking(g, 0);
      // 右：渡すカードと、投稿の文
      const x = 600, y = 110, w = 520, h = (w * CARD.h) / CARD.w;
      if (cv) g.drawImage(cv, x, y, w, h);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
      const note = msg || (willCopy() ? 'X が開いたら、投稿の欄で画像を貼り付けてください' : '画像を保存してから、X の投稿に付けてください');
      g.font = `700 18px ${BODY}`; g.fillStyle = msg ? '#9dffb0' : '#fff3c4';
      let ty = y + h + 30;
      for (const l of wrap((t) => g.measureText(t).width, note, w, 2)) { g.fillText(l, x, ty); ty += 26; }
      g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.72)'; ty += 8;
      const n = d.fanwork ? 3 : 2, tw = Math.min(w, btnEdge(app, ty - 10, ty + n * 22 - 10) - x - 8);
      for (const l of wrap((t) => g.measureText(t).width, `投稿の文：${d.text}`, tw, n, SHARE_TAG)) { g.fillText(l, x, ty); ty += 22; }
      g.restore();
      menu.draw(g);
    },
  };
}
