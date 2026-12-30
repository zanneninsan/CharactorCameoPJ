// アカウントの画面（設定 → アカウント）。連携、ログイン、保存の状態、どちらの記録を使うか、控え、ログアウト、消す。2026-12-25 追加。
// 仕組みは cloud.js。README「アカウントとクラウド保存」。文・並びは仮。設定（cloud-config.js）が空のあいだは、ここへ来る道が無い。
//
// 決まり：
//   ・メールアドレス・名前・アイコンを画面に出さない（配信で映るため）。出すのは「ログイン中」だけ
//   ・Google の小窓は、人が押した直後にしか開けない。1つの押しで1つだけ、指が離れてから開き、前後に押しっぱなしを忘れさせる（share.js と同じ）
//   ・「アカウント連携」と「ログイン」は、別の入口（2026-12-30 ユーザー指定）。小窓のあとで、端末の記録が失われるなら、進む前にかならず伝える（gate）
//   ・持ち主のいる記録は、その人でログインしている間だけ遊べる（2026-12-30 ユーザー指定）。ログインが切れているときは、ホームからここへ来て、札（LOCK）で選んでもらう
//   ・確かめている途中で画面を離れたら、やめたのと同じ（exit で cloud.refuse）
//   ・はい／いいえは、ゲームの中のメニューで。先頭は、何も変わらない行（「やめる」「あとで」）
import { W } from './level.js';
import { DISP, BODY, NUM, tracking } from './fonts.js';
import { assets } from './assets.js';
import { createMenu, btnTop } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { save } from './save.js';
import { storyTotal } from './records.js';
import { charById, colorOf } from './characters.js';
import { cloud, inApp } from './cloud.js';
import { debug } from './debug.js';
import { STAGE_MAX } from './userlevels.js';
import { whenReleased } from './dialog.js';
import { openPage, pressedNow, forget, HINT_PRESS } from './share.js';

const two = (n) => String(n).padStart(2, '0');
export const when = (ms) => { const d = new Date(ms); return ms > 0 && Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${two(d.getMinutes())}` : ''; };
const OPEN_OUT = 'アプリの中のブラウザでは、ログインできないことがある。Chrome や Safari などのブラウザで開き直してください';
// ログインできなかったわけ → 出す文
const LOGIN = {
  closed: 'やめた。記録は、この端末にそのまま',
  blocked: `小窓を開けなかった。もう一度押すか、ブラウザで開き直してください`,
  unsupported: 'このブラウザではログインできない。Chrome や Safari などのブラウザで開き直してください',
  domain: 'いまはログインできない（公開先の設定がまだ）。記録は、この端末にそのまま',
  net: '通信できなかった。つながる所で、もう一度',
  other: 'ログインできなかった。時間をおくか、ブラウザで開き直してください',
  newer: 'クラウドの記録は、新しい版のゲームで保存された物。ページを読み直してから、もう一度',
  broken: 'クラウドの記録を読めなかった。何も変えていない',
  room: '端末に保存できなかったので、何も変えていない（ブラウザの保存の空きを確かめてください）',
  moved: '別のタブで、アカウントの状態が変わっていたので、合わせた。もう一度、画面を見てください',
  mismatch: 'ログイン中とは別のアカウントだった。同じアカウントを選んでください',
};
// ログアウト・札（ログインが切れた）・連携を切る：ボタンの名前と文（仮。2026-12-30）。変えるときは、ここだけ
const OUT = {
  row: 'ログアウト', sub: '記録はアカウントに残る', go: 'ログアウトする', head: 'ログアウトしますか？',
  body: ['この端末は、まっさらの記録になる', 'いまの記録は消えない。同じアカウントでログインすると、続きから遊べる'], small: '作ったステージと、音などの設定は、この端末に残る',
  wait: 'まだ保存していない分は、先に保存する。通信できないときは、この端末にしまっておく',
  done: 'ログアウトした。記録は消えていない。同じアカウントでログインすると戻る',
  kept: 'ログアウトした。まだ保存できていない分は、この端末にしまった。この端末でログインすると戻る',
  left: 'ログアウトした。ランキングからは、まだ消えていない。つぎにログインしたときに消す',
  room: '端末に記録をしまえなかったので、ログアウトしていない。つながる所で「いま保存する」を押してから、もう一度',
};
const LOCK = {
  head: 'この端末の記録は、アカウントの物', body: 'いまは、ログインしていない。続きを遊ぶには、同じアカウントでログインする',
  fresh: 'まっさらの記録で始めても、いまの記録は消えない。この端末にしまっておき、同じアカウントでログインすると戻る',
  gone: ['この記録のアカウントは、消されている', '別の端末で連携を切ったので、この端末の記録の続きは遊べない。まっさらの記録で始められる'],
  login: 'ログインする', loginSub: '続きから遊ぶ', start: 'まっさらの記録で始める', startSub: 'いまの記録は消えない', startGone: '', done: 'まっさらの記録にした。前の記録は、この端末にしまってある',
  doneGone: 'まっさらの記録にした',
};
const CUT = {
  row: '連携を切る', sub: 'アカウントを消す', stuck: '途中で止まっている', go: '連携を切って、消す', head: '連携を切って、アカウントを消しますか？',
  body: (id) => `${id ? `ID ${id} の、` : ''}クラウドの記録・ステージ・ランキングの成績が消える。元には戻せない`,
  here: '記録は、この端末にだけ残る。ほかの端末にある、このアカウントの記録は、使えなくなる', small: '遊ぶのをやめる・別の人に替わるだけなら「ログアウト」',
  done: '連携を切って、アカウントを消した。記録は、この端末に残っている',
};
// できたとき（cloud.did） → 出す文
const DONE = {
  link: '連携した。この端末の記録を、クラウドにも保存する',
  start: '連携した。はじめから遊べる',
  login: 'ログインした。アカウントの記録にした',
  joined: '連携ずみのアカウントなので、ログインした。アカウントの記録にした',
  resume: 'ログインした。この端末の続きから遊べる',
  back: 'ログインした。前の記録の、続きから遊べる',
};
// 気になる事（cloud.note） → 出す文
const NOTE = {
  net: 'いまは通信できない。記録は端末にある。つながったら保存する',
  denied: 'クラウドに断られた。ログアウトして、ログインし直してください',
  other: '保存できなかった。記録は端末にある。あとで、もう一度ためす',
  newer: 'クラウドの記録は、新しい版のゲームで保存された物。ページを読み直してください',
  broken: 'クラウドの記録を読めなかった。上書きはしていない',
  big: '記録が大きすぎて、クラウドに保存できない',
  expired: 'ログインが切れた',
  gone: 'アカウントが消されていた',
};
const NO_ROOM = LOGIN.room;
// 自作ステージのほうの、気になる事（cloud.stages.note） → 出す文
const STAGE_NOTE = {
  net: NOTE.net,
  denied: '作ったステージの保存を、クラウドに断られた。端末には残っている',
  other: '作ったステージを、クラウドに保存できなかった。端末には残っている。あとで、もう一度ためす',
  newer: 'クラウドのステージは、新しい版のゲームで保存された物。ページを読み直してください',
  big: '大きすぎて、クラウドに保存できないステージがある。この端末だけに残っている',
  full: 'この端末の保存がいっぱいなので、クラウドのステージを受け取れない',
};

// ランキングに載らない人への知らせ（ランキングの画面でも出す）。2026-12-30 ユーザー指定
export const BARRED = 'デバッグで書きかえた記録なので、ランキングに載らない。記録を初期化すると、載るようになる';
// 初期化・デバッグ前へ戻すのが、できなかったわけ（cloud.erase・cloud.revert の返り値）
const NOT_DONE = { moved: '別のタブで記録が変わっていたので、何も変えていない。もう一度、画面を見てください', room: LOGIN.room };
// デバッグで書きかえる前の控え。前の版が、もう印の付いた記録を控えていることがあるので、印の無い物だけ
const clean = () => { const b = debug.backup(); return b && b.data.debugged !== true ? b : null; };

export function createAccountScene(app) {
  // mode：main／wait（小窓を開いている）／gate（つなぐ前の確認）／ask（どちらを使うか）／keep（控えへ戻す確認）／out（ログアウトの確認）／erase・relogin（消す確認）／wipe（記録を初期化する確認）／busy（待つだけ）
  let mode = 'main', menu = null, sig = '', msg = '', bad = false, live = false, visit = 0, ready = null, busy = '', auto = false, later = false, turn = 0, retry = null, from = '', onward = null, straight = false; // straight：ランキングの画面から、初期化の確認へじかに来た
  const leave = () => (from ? app.go(from) : cloud.shut ? app.go('title') : onward ? onward() : app.go('home', auto ? { later: true } : { open: 'settings', at: 'アカウント' }));
  const tell = (t, isBad = false) => { msg = t; bad = isBad; };
  const set = (m) => { mode = m; sig = ''; };
  const ask = (m) => { tell(''); set(m); }; // 確かめる画面へ。前の知らせは消す

  // 記録が入れかわったあと：使うキャラの絵がまだ無ければ、読み終わるまで待つ（絵が無いまま始めると、残念院さんになるため）
  function swapped(text) {
    const c = charById(save.data.char), col = colorOf(c), mine = visit;
    const done = (ok) => {
      if (!live || mine !== visit) return;
      if (auto && ok) { leave(); return; }
      tell(ok ? text : `${text}（キャラクターの絵は読めなかった。キャラクターの画面で、もう一度読む）`); set('main');
    };
    if (assets.charReady(c.key) && (!col || assets.charReady(col.key))) { done(true); return; }
    busy = 'キャラクターの絵を読み込んでいる…'; set('busy');
    Promise.all([assets.loadChar(c.key), col ? assets.loadSkin(col.key, c.key) : true]).then(([ok]) => done(!!ok), () => done(false));
  }
  // 小窓を1つ開く。離れるのを待ち、その間に画面が変わっていたら開かない
  async function popup(fn, after) {
    const mine = visit, from = mode;
    await whenReleased();
    if (!live || mine !== visit || mode !== from) return;
    if (!pressedNow()) { tell(HINT_PRESS, true); sig = ''; return; }
    app.input.forget(); forget();
    retry = () => popup(fn, after); // 「もう一度 小窓を開く」。前の小窓は閉じられ、その返事は捨てる（turn で見分ける）
    const no = turn += 1;
    set('wait');
    const r = await fn();
    if (no !== turn) return;
    app.input.forget(); forget(); // 小窓から戻った（全画面は解けている。戻すのは、右上の全画面のボタン）
    if (!live || mine !== visit) return;
    after(r);
  }
  // kind：'link'（アカウント連携）か 'login'（ログイン）
  const enter = (kind) => () => popup(() => cloud.login(kind), (r) => {
    if (r === 'gate') { ask('gate'); return; }
    if (!r) { swapped(DONE[cloud.did]); return; }
    tell(LOGIN[r] || LOGIN.other, r !== 'closed'); set('main');
  });
  const accept = async () => {
    const mine = visit;
    busy = 'アカウントにつないでいる…'; set('busy');
    const ok = await cloud.accept();
    if (!live || mine !== visit) return;
    if (ok) swapped(DONE[cloud.did]); else { tell(cloud.did === 'moved' ? LOGIN.moved : LOGIN.room, true); set('main'); }
  };
  const refuse = () => wait('やめている…', async () => { await cloud.refuse(); tell(LOGIN.closed); return ''; });
  let next = 'main'; // 待ったあとに出す画面
  async function wait(text, fn) {
    const mine = visit;
    busy = text; set('busy');
    const r = await fn();
    if (!live || mine !== visit) return;
    if (r) tell(r, true);
    set(next); next = 'main';
  }
  async function logout() {
    const mine = visit;
    busy = 'ログアウトしている…'; set('busy');
    const r = await cloud.logout();
    if (!live || mine !== visit) return;
    if (r.ok) swapped(r.left ? OUT.left : r.kept ? OUT.kept : OUT.done); else { tell(r.moved ? LOGIN.moved : OUT.room, true); set('main'); }
  }
  const erase = () => wait('消している…', async () => {
    const r = await cloud.remove();
    if (r === 'again') { next = 'relogin'; tell(''); return ''; }
    if (r === 'expired') return NOTE.expired;
    if (r === 'denied' && !cloud.removing) return 'クラウドに断られたので、まだ消していない。ページを読み直して、もう一度「連携を切る」を押してください'; // 開いたままの古い版は、新しいルールに断られることがある
    if (r) return cloud.removing ? `最後まで消せなかった。通信できる所で、もう一度「${CUT.row}」を押してください` : (LOGIN[r] || '消せなかった。時間をおいて、もう一度');
    tell(CUT.done);
    return '';
  });
  async function prepare() {
    const mine = visit;
    ready = null; sig = '';
    const ok = await cloud.prepare();
    if (live && mine === visit) { ready = ok; sig = ''; }
  }

  function rows() {
    const back = { label: 'もどる', onPick: leave };
    const keep = cloud.keep();
    if (mode === 'busy') return [{ label: '待っています…', disabled: true }, ...(/^(消し|やめ|ログアウト)/.test(busy) ? [] : [back])];
    if (mode === 'wait') return [back, { label: 'もう一度 小窓を開く', onPick: () => retry() }];
    if (mode === 'ask') {
      const pick = (side) => () => {
        if (!cloud.pick(side)) { tell(NO_ROOM, true); set('main'); later = true; return; }
        if (side === 'cloud') swapped('クラウドの記録にした'); else if (auto) leave(); else { tell('この端末の記録にした'); set('main'); }
      };
      return [
        { label: 'あとで選ぶ', onPick: () => { later = true; if (auto) leave(); else set('main'); } },
        { label: 'この端末の記録を使う', side: 'local', onPick: pick('local') },
        { label: 'クラウドの記録を使う', side: 'cloud', onPick: pick('cloud') },
      ];
    }
    if (mode === 'gate') {
      const t = cloud.gate;
      return [{ label: 'やめる', sub: '何も変えない', onPick: refuse }, ...(t ? [{ label: t.say === 'lose' ? 'ログインする' : t.none ? 'このアカウントと連携する' : 'この端末の記録を連携する', sub: t.say === 'empty' ? '' : 'この端末の記録は失われる', onPick: accept }] : [])];
    }
    const no = { label: 'やめる', onPick: () => set('main') };
    if (mode === 'keep') return [no, { label: '控えの記録へ戻す', onPick: () => { if (cloud.restore()) swapped('控えの記録へ戻した'); else { tell('戻せなかった。何も変えていない', true); set('main'); } } }];
    if (mode === 'erase') return [no, { label: CUT.go, onPick: erase }];
    if (mode === 'out') return [no, { label: OUT.go, onPick: logout }];
    if (mode === 'relogin') return [no, { label: 'Google でログインし直して消す', onPick: () => popup(() => cloud.reauth(), (r) => { if (r) { tell(LOGIN[r] || LOGIN.other, r !== 'closed'); set('main'); } else erase(); }) }];
    if (mode === 'wipe') {
      const b = clean();
      return [
        { label: 'やめる', sub: '記録を残す', onPick: () => (straight ? leave() : set('main')) },
        ...(b ? [{ label: 'デバッグ前の記録へ戻す', sub: when(b.at), side: 'before', onPick: () => { straight = false; const r = cloud.revert(() => debug.restore()); if (!r) swapped(`デバッグ前の記録へ戻した。${ranked()}`); else { tell(NOT_DONE[r], true); set('main'); } } }] : []),
        { label: '記録を初期化する', sub: '元に戻せない', side: 'wipe', onPick: () => { straight = false; const r = cloud.erase(); if (!r) tell(`記録を初期化した。${ranked()}`); else tell(NOT_DONE[r], true); set('main'); } },
      ];
    }
    const page = new URL('privacy.html', location.href).href;
    const policy = { label: 'プライバシーポリシー', sub: '別のタブで開く', onPick: () => { const mine = visit; openPage(page, () => live && mine === visit).then((t) => { if (t && live && mine === visit) tell(t, true); }); } };
    const again = { label: 'もう一度つなぐ', sub: 'つながらない', onPick: prepare };
    if (cloud.locked) {
      const gone = cloud.locked === 'gone', fresh = { label: LOCK.start, sub: gone ? LOCK.startGone : LOCK.startSub, onPick: () => { if (cloud.fresh()) swapped(gone ? LOCK.doneGone : LOCK.done); else tell(NO_ROOM, true); } };
      return [...(gone ? [] : [ready === false ? again : { label: LOCK.login, sub: ready ? LOCK.loginSub : '準備中…', disabled: !ready, onPick: enter('login') }]), fresh, policy, back];
    }
    const kept = keep ? [{ label: cloud.on ? '選ばなかった記録へ戻す' : '前の記録へ戻す', sub: `${when(keep.at)} の控え`, onPick: () => ask('keep') }] : [];
    const wipe = cloud.rank.barred && !cloud.removing ? [{ label: '記録を初期化する', sub: 'ランキングに載せる', side: 'wipe', onPick: () => ask('wipe') }] : [];
    if (!cloud.on) {
      const door = (label, sub, side) => ({ label, sub: ready ? sub : '準備中…', side, disabled: !ready, onPick: enter(side) });
      const doors = ready === false ? [again] : [door('アカウント連携', 'はじめての人', 'link'), door('ログイン', '連携ずみの人', 'login')];
      return [...doors, ...wipe, ...kept, policy, back];
    }
    const idle = { label: CUT.row, sub: cloud.removing ? CUT.stuck : CUT.sub, onPick: () => ask('erase') };
    if (cloud.removing) return [idle, policy, back];
    return [
      // 選ぶまでは保存を止めているので、「いま保存する」の代わりに出す
      cloud.due() === 'ask' ? { label: 'どちらの記録を使うか選ぶ', onPick: () => { later = false; set('ask'); } }
        : { label: 'いま保存する', sub: cloud.waiting ? 'まだの分がある' : '保存ずみ', onPick: () => wait('保存している…', async () => { const n = await cloud.saveNow(); const bad = NOTE[n] || STAGE_NOTE[cloud.stages.note] || ''; if (!bad && !cloud.waiting) tell('保存した'); return bad; }) },
      // ランキングに載るか（src/cloud-rank.js）。記録に入るので、どの端末でも同じになる
      { label: `ランキングに載る：${save.data.profile.hide ? 'いいえ' : 'はい'}`, sub: '名前・成績の公開', onPick: () => { const on = save.data.profile.hide; cloud.rank.show(on); tell(on ? 'ランキングに載るようにした' : 'ランキングから消す。ほかの人には見えなくなる'); } },
      ...wipe, ...kept, policy,
      { label: OUT.row, sub: OUT.sub, onPick: () => ask('out') },
      idle, back,
    ];
  }
  // 印の無い記録になったあと、ランキングに載るには
  const ranked = () => (!cloud.on ? 'アカウント連携をすると、ランキングに載る' : save.data.profile.hide ? '「ランキングに載る」を「はい」にすると、ランキングに載る' : 'ランキングに載るようになった');
  function refresh() {
    const list = rows(), s = `${mode}|${list.map((r) => `${r.label}/${r.sub || ''}/${r.disabled ? 1 : 0}`).join('|')}`;
    if (s === sig && menu) return;
    const old = menu && menu.items[menu.index], sameMode = sig.split('|')[0] === mode;
    sig = s;
    const cancel = mode === 'main' || mode === 'wait' ? leave : mode === 'busy' ? undefined : mode === 'ask' || mode === 'gate' || mode === 'wipe' ? list[0].onPick : () => set('main');
    menu = createMenu(app, list, { x: 90, y: 132, w: 500, lineH: 56, onCancel: cancel });
    const i = sameMode && old ? list.findIndex((r) => r.label.split('：')[0] === old.label.split('：')[0] && !r.disabled) : -1; // 「：」のうしろは、押すと変わる所
    if (i >= 0) menu.index = i;
    // しまってある記録がある端末では、はじめから「ログイン」の行に置く
    else if (mode === 'main' && !cloud.on && !cloud.locked && cloud.stowed && list[1].side === 'login' && !list[1].disabled) menu.index = 1;
  }

  // ---- 右の札 ----
  // スマホの横持ちでは、メニューがスティックをよけて右へ寄るぶん、札も右へ。右端は全画面のボタンを、下端は「決定」「戻る」をよける（gacha-scene.js の一覧と同じ数）
  const PY = 132;
  let PX = 640, PW = 580;
  function panel(g) {
    const pl = menu.place();
    PX = Math.max(640, Math.ceil(pl.mx + pl.mw + 18)); PW = (app.btnZone ? 1166 : W - 60) - PX;
    const h = Math.min(380, btnTop(app, PX, PX + PW) - PY - 4);
    g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(PX, PY, PW, h, 8); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
  }
  // 文の並び：[字, 色, 大きさ]。返り値は、つぎの y
  function text(g, list, y) {
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const [t, color, size = 20] of list) {
      g.font = `700 ${size}px ${BODY}`; g.fillStyle = color || '#fff3c4';
      for (const l of wrapText(g, t, PW - 48)) { g.fillText(l, PX + 24, y); y += Math.round(size * 1.5); }
      y += 10;
    }
    return y;
  }
  const DIM = 'rgba(255,243,196,0.75)', RED = '#ff9d8a', GREEN = '#9dffb0';
  // つなぐ前の確認：失われる記録と、これから使う記録
  function drawGate(g) {
    const t = cloud.gate;
    if (!t) return;
    panel(g);
    const list = [];
    if (t.say === 'lose') {
      if (t.kind === 'link') list.push(['もう連携ずみのアカウント。進むとログインになる', '#ffd84a', 20]);
      list.push(['ログインすると、この端末の記録は失われ、アカウントの記録になる', RED, 20]);
    } else list.push(['このアカウントには、まだ記録が無い', '#ffd84a', 22], [t.none ? 'このアカウントと連携して、ここから始める。ちがうアカウントを選んだときは「やめる」' : 'この端末の記録を、このアカウントに連携して、クラウドに保存する。ちがうアカウントを選んだときは「やめる」'], ['連携すると、プレイヤー名・アイコン・アカウントID・成績が、ランキングに載り、だれでも見られる（載らないようにもできる）', DIM, 16]);
    if (t.barred) list.push(['アカウントの記録は、ランキングに載らない物', '#fff3c4', 16]);
    let y = text(g, list, PY + 38);
    if (t.say === 'empty') { if (!t.none) text(g, [[`この端末：${t.local.stages}話・レベル ${t.local.lv}・金貨 ${t.local.coins}`, '#fff', 18]], y + 4); return; }
    // 2つのあらまし。左が消えるほう
    const cols = [['この端末', '失われる', RED, t.local], ...(t.cloud ? [['アカウント', `${when(t.at)} に保存`, GREEN, t.cloud]] : [])], cw = Math.min(150, (PW - 150) / 2), x0 = PX + PW - 20 - cw * cols.length;
    g.textBaseline = 'alphabetic'; g.textAlign = 'center'; y += 4;
    cols.forEach(([n, s, c], i) => { const x = x0 + cw * (i + 0.5); g.font = `800 19px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(n, x, y); g.font = `700 14px ${BODY}`; g.fillStyle = c; g.fillText(s, x, y + 20); });
    SUMS.forEach(([n, f], i) => {
      const ly = y + 47 + i * 25;
      g.textAlign = 'left'; g.font = `800 17px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText(n, PX + 24, ly, x0 - PX - 30);
      g.textAlign = 'center'; g.font = `900 20px ${NUM}`; cols.forEach(([, , , o], k) => { g.fillStyle = k ? '#fff' : DIM; g.fillText(String(f(o)), x0 + cw * (k + 0.5), ly); });
    });
  }
  const SUMS = [['話（全員で）', (o) => `${o.stages} / ${storyTotal()}`], ['レベル', (o) => o.lv], ['金貨', (o) => o.coins], ['金の印（全員）', (o) => o.seals], ['称号', (o) => o.medals], ['景品', (o) => o.prizes]];
  function drawAsk(g) {
    const s = cloud.sides();
    if (!s) return;
    panel(g);
    const cur = menu.items[menu.index], side = cur && cur.side, cw = Math.min(176, (PW - 160) / 2), cx = [PX + PW - 30 - cw * 2, PX + PW - 24 - cw];
    ['local', 'cloud'].forEach((k, i) => {
      if (side === k) { g.fillStyle = 'rgba(212,167,44,0.28)'; g.beginPath(); g.roundRect(cx[i], PY + 14, cw, 292, 6); g.fill(); g.strokeStyle = '#ffd84a'; g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `800 22px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(k === 'local' ? 'この端末' : 'クラウド', cx[i] + cw / 2, PY + 46);
      g.font = `700 14px ${BODY}`; g.fillStyle = DIM; g.fillText(k === 'local' ? 'いまの記録' : `${when(s.at)} に保存`, cx[i] + cw / 2, PY + 68);
    });
    SUMS.forEach(([n, f], i) => {
      const y = PY + 108 + i * 37;
      g.textAlign = 'left'; g.font = `800 19px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText(n, PX + 24, y, cx[0] - PX - 32); // スマホの幅では、長い名前を列の手前で縮める
      g.textAlign = 'center'; g.font = `900 24px ${NUM}`; g.fillStyle = '#fff';
      g.fillText(String(f(s.local)), cx[0] + cw / 2, y + 1); g.fillText(String(f(s.cloud)), cx[1] + cw / 2, y + 1);
    });
    text(g, [['選ばなかったほうは、この端末に控えとして残る（控えは1つ。前の控えとは入れかわる）', DIM, 16]], PY + 332);
  }
  function drawPanel(g) {
    if (mode === 'ask') { drawAsk(g); return; }
    if (mode === 'gate') { drawGate(g); return; }
    const list = [];
    if (mode === 'busy') list.push([busy, '#ffd84a', 24]);
    else if (mode === 'wait') list.push(['小窓で、Google にログインしてください', '#ffd84a', 22], ['小窓が出ないときは「もう一度 小窓を開く」。ログインしなくても、今までどおり遊べる', DIM, 18]);
    else if (mode === 'keep') {
      const k = cloud.keep();
      if (k) list.push([`${when(k.at)} の控えへ戻す`, '#ffd84a', 24], [`控え：${k.sum.stages}話・レベル ${k.sum.lv}・金貨 ${k.sum.coins}`], [`いま：${cloud.outline().stages}話・レベル ${cloud.outline().lv}・金貨 ${cloud.outline().coins}`], [`いまの記録が、かわりに控えになる（控えは1つ）${cloud.on ? '。クラウドにも、戻した記録を保存する' : ''}`, DIM, 18]);
    } else if (mode === 'erase') list.push([CUT.head, RED, 22], [CUT.body(cloud.id)], [CUT.here], [CUT.small, DIM, 18]);
    else if (mode === 'out') list.push([OUT.head, '#ffd84a', 24], ...OUT.body.map((t) => [t]), ...(cloud.waiting ? [[OUT.wait, '#ffd84a', 18]] : []), [OUT.small, DIM, 18]);
    else if (mode === 'wipe') {
      const b = clean(), cur = menu.items[menu.index], side = cur && cur.side;
      if (side === 'before') list.push(['デバッグで書きかえる前の記録へ戻す', '#ffd84a', 22], [`${when(b.at)} の記録に戻る。そのあとに遊んだ分は無くなる`], ['戻した記録は、ランキングに載せられる', DIM, 18]);
      else list.push(['記録を初期化しますか？', RED, 22], ['全キャラのレベル・技・金貨・称号・景品・遊んだ記録を消して、はじめから。元には戻せない'], ['使うキャラ・難しさ・プレイヤー名・作ったステージは残る', DIM, 18]);
      if (cloud.on) list.push(['ログイン中なので、クラウドの記録も入れかわる', RED, 18]);
    } else if (mode === 'relogin') list.push(['もう一度ログインが要る', '#ffd84a', 24], ['消す前に、本人かどうかを確かめる。まだ、何も消していない'], ['配信中は注意：小窓に、メールアドレスが出ることがある', DIM, 18]);
    else if (cloud.on) {
      const o = cloud.outline(), s = cloud.stages;
      list.push([cloud.id ? `● ログイン中　ID ${cloud.id}` : '● ログイン中', GREEN, 24], [cloud.at ? `最後に保存した時刻：${when(cloud.at)}` : 'ゲームの記録は、まだ保存していない'], [`いまの記録：${o.stages}話・レベル ${o.lv}・金貨 ${o.coins}`], [`作ったステージ：${s.kept} / ${STAGE_MAX}本を保存${s.mine > s.kept ? `（この端末だけの物 ${s.mine - s.kept}本）` : ''}`]);
      if (cloud.removing) list.push(['消している途中で止まっている。「連携を切る」を、もう一度押してください', RED, 18]);
      else if (cloud.foreign && !['newer', 'broken'].includes(cloud.note)) list.push(['この端末にあるのは、別のアカウントの記録。つながると、このアカウントの記録に替わる', RED, 18]);
      else if (NOTE[cloud.note]) list.push([NOTE[cloud.note], RED, 18]);
      else if (cloud.due() === 'ask') list.push(['別の端末で進んだ記録がある。どちらを使うか選ぶまで、保存を止めている', RED, 18]);
      else if (STAGE_NOTE[s.note]) list.push([STAGE_NOTE[s.note], RED, 18]);
      else if (!cloud.rank.barred) list.push(['記録とステージが変わると、自動で保存する。別の端末でログインすると、続きから遊べる', DIM, 18]);
      if (!cloud.removing && cloud.rank.barred) list.push([BARRED, RED, 18]);
      else if (!cloud.removing && cloud.rank.state === 'hide') list.push(['ランキングには、載っていない', DIM, 18]);
    } else if (cloud.locked) {
      if (cloud.locked === 'gone') list.push([LOCK.gone[0], '#ffd84a', 22], [LOCK.gone[1]]);
      else list.push([LOCK.head, '#ffd84a', 22], [LOCK.body], [LOCK.fresh, GREEN, 18]);
      const o = cloud.outline(); list.push([`いまの記録：${o.stages}話・レベル ${o.lv}・金貨 ${o.coins}`, DIM, 18]);
      if (ready === false && cloud.locked !== 'gone') list.unshift(['いまはつながらないので、ログインできない', RED, 18]);
    } else {
      const cur = menu.items[menu.index], side = cur && cur.side, free = ['連携しなくても、今までどおり遊べる', DIM, 16], mind = ['配信中は注意：小窓に、メールアドレスが出ることがある', DIM, 16];
      // 選んでいる入口の説明。「失われる」は、押す前にも伝える
      if (side === 'login') {
        list.push(['ログイン', '#ffd84a', 24], ['連携ずみのアカウントの記録を、この端末で使う']);
        if (cloud.stowed) list.push(['この端末に、しまってある記録がある。同じアカウントでログインすると戻る', GREEN, 18]);
        if (!cloud.blank) list.push(['ログインすると、この端末の記録は失われる', RED], ['この端末の記録を残したいときは「アカウント連携」', '#fff3c4', 18]);
        list.push(mind);
      } else {
        list.push(['アカウント連携', '#ffd84a', 24], ['この端末の記録と、作ったステージを、Google アカウントにつないでクラウドに保存する。別の端末でも、続きから遊べる'], cloud.rank.barred ? [BARRED, RED, 18] : ['連携すると、プレイヤー名・アイコン・アカウントID・成績が、ランキングに載り、だれでも見られる（設定で、載らないようにもできる）', '#fff3c4', 16], free, mind);
      }
      if (NOTE[cloud.note]) list.unshift([NOTE[cloud.note], RED, 18]);
      if (inApp(navigator.userAgent || '', !!navigator.standalone)) list.unshift([OPEN_OUT, RED, 18]);
      if (ready === false) list.unshift(['いまはつながらない。ゲームは、このまま遊べる', RED, 18]);
      if (side !== 'login' && (msg || list[0][0] !== 'アカウント連携')) list.splice(list.indexOf(free), 1); // 知らせも出すと、スマホの幅では枠に入りきらない
    }
    if (msg && mode !== 'busy' && mode !== 'wait') list.unshift([msg, bad ? RED : GREEN, 20]);
    panel(g);
    text(g, list, PY + 44);
  }

  return {
    // p.back：もどる先の場面（ランキングから来たとき）
    // p.wipe：記録を初期化する確認から（ランキングの「記録を初期化する」）
    // p.next：済んだら進む先（遊び始める所で、ログインが切れていたとき。main.js の go）
    // p.auto：題名の画面から、別の端末で進んだ記録のことで来た（終わったら題名へ戻る）
    get mode() { return mode; }, // 動作確認用
    enter(p) {
      live = true; visit += 1; auto = !!(p && p.auto); from = (p && p.back) || ''; onward = (p && p.next) || null; later = false; menu = null; tell(''); next = 'main'; straight = !!(p && p.wipe) && cloud.rank.barred && cloud.due() !== 'ask' && !cloud.removing; set(straight ? 'wipe' : 'main'); ready = cloud.ready ? true : null;
      prepare(); refresh(); app.audio.bgm('title');
    },
    exit() { live = false; cloud.refuse(); },
    touchHide: () => (mode === 'busy' ? 'pad' : ''),
    update() {
      if (mode === 'main' && cloud.moved) { if (cloud.look()) swapped(auto ? '' : LOGIN.moved); return; }
      if (mode === 'main') {
        const d = cloud.due();
        if (d === 'take' && !later) { if (cloud.take()) swapped('クラウドの記録の、つづきから'); else { later = true; tell(NO_ROOM, true); } }
        else if (d === 'ask' && !later) set('ask');
        else if (auto && !d && !cloud.shut) { leave(); return; }
      } else if (mode === 'ask' && cloud.due() !== 'ask') set('main');
      else if (mode === 'gate' && !cloud.gate) set('main');
      if (!live) return;
      refresh(); menu.update(app.input);
    },
    draw(g) {
      if (!menu) return;
      backdrop(g);
      heading(g, mode === 'ask' ? 'どちらの記録を使う？' : mode === 'gate' ? 'つなぐ前の確認' : mode === 'wipe' ? '記録の初期化' : 'アカウント');
      g.save(); tracking(g, 0); drawPanel(g); g.restore();
      menu.draw(g);
    },
  };
}
