// 結果の画面の「シェア」。結果のカード（画像）を作り、共有シートか、X の投稿画面へ渡す。2026-12-25 追加
// （ユーザー指定：「スクショ付きでSNSポストさせる方法ってあるんだっけ？ クリア画面とかをSNSポストさせたい」。カードの中身・文・タグは仮）。
//
// 流れ：結果が出そろったら prepare（カードを先に作っておく） → 行を押したら start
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

// カードを描く（1200×675）。pic：そのキャラの結果の一枚絵（どれも左4割が空いている）。top：上をそろえて切る
export function drawCard(g, d, pic, logo, top = true) {
  const cw = CARD.w, ch = CARD.h;
  g.fillStyle = '#151217'; g.fillRect(0, 0, cw, ch);
  if (pic) { const k = Math.max(cw / pic.width, ch / pic.height), w = pic.width * k, h = pic.height * k; g.drawImage(pic, (cw - w) / 2, top ? 0 : (ch - h) / 2, w, h); }
  const grad = g.createLinearGradient(0, 0, cw * 0.62, 0);
  grad.addColorStop(0, 'rgba(21,18,23,0.9)'); grad.addColorStop(0.65, 'rgba(21,18,23,0.62)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
  g.fillStyle = grad; g.fillRect(0, 0, cw, ch);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  if (logo) g.drawImage(logo, 40, 24, 300, (300 * logo.height) / logo.width);
  else { g.font = `800 34px ${DISP}`; outlined(g, '残念院さんアクション', 48, 100, '#ffd84a', 6); }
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
  // 下の帯：公開先と、版の番号（と、明記の要るゲストの権利の一言）
  g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(0, 627, cw, 48);
  g.fillStyle = '#d4a72c'; g.fillRect(0, 627, cw, 2);
  g.font = `700 23px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(SHARE_URL.replace(/^https:\/\//, ''), 48, 659);
  g.textAlign = 'right'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText(`v${d.version}`, cw - 28, 658);
  // 権利の一言（版の番号の左。公開先の字に届かない幅におさめる）
  if (d.fanwork) { g.font = `700 19px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(d.fanwork, cw - 92, 658, 380); }
  g.textAlign = 'left';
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

  function make() {
    const C = currentChar(assets), pic = assets.img(`${C.key}result-clear`);
    cv = document.createElement('canvas'); cv.width = CARD.w; cv.height = CARD.h;
    drawCard(cv.getContext('2d'), d, pic || assets.img(`${C.key}cutin-ultimate`), assets.img('logo-title'), !!pic);
    const mine = cv;
    return new Promise((ok) => mine.toBlob(ok, 'image/png')).then((b) => {
      if (mine === cv && b) file = new File([b], d.file, { type: 'image/png' });
    });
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
      d = shareData(p, C.name, VERSION, C.fanwork, cloud.id);
      try { making = make().catch((e) => console.warn('シェアの画像を作れません:', e)); } catch (e) { cv = null; making = null; console.warn('シェアの画像を作れません:', e); }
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
      g.font = `800 32px ${DISP}`; tracking(g, 4); g.fillStyle = '#ffd84a'; g.fillText('結果をシェア', 116, 90); tracking(g, 0);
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
