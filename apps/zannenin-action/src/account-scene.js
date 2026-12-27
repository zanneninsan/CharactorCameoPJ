// アカウントの画面（設定 → アカウント）。ログイン、保存の状態、どちらの記録を使うか、控え、ログアウト、消す。2026-12-25 追加。
// 仕組みは cloud.js。README「アカウントとクラウド保存」。文・並びは仮。設定（cloud-config.js）が空のあいだは、ここへ来る道が無い。
//
// 決まり：
//   ・メールアドレス・名前・アイコンを画面に出さない（配信で映るため）。出すのは「ログイン中」だけ
//   ・Google の小窓は、人が押した直後にしか開けない。1つの押しで1つだけ、指が離れてから開き、前後に押しっぱなしを忘れさせる（share.js と同じ）
//   ・はい／いいえは、ゲームの中のメニューで。先頭は、何も変わらない行（「やめる」「あとで」）
import { W } from './level.js';
import { DISP, BODY, NUM, tracking } from './fonts.js';
import { assets } from './assets.js';
import { createMenu, btnTop } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { STAGES } from './levels.js';
import { save } from './save.js';
import { charById, colorOf } from './characters.js';
import { cloud, inApp } from './cloud.js';
import { STAGE_MAX } from './userlevels.js';
import { whenReleased } from './dialog.js';
import { openPage, pressedNow, forget, HINT_PRESS } from './share.js';

const two = (n) => String(n).padStart(2, '0');
export const when = (ms) => { const d = new Date(ms); return ms > 0 && Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${two(d.getMinutes())}` : ''; };
const OPEN_OUT = 'アプリの中のブラウザでは、ログインできないことがある。Chrome や Safari などのブラウザで開き直してください';
// ログインできなかったわけ → 出す文
const LOGIN = {
  closed: 'ログインをやめた。記録は、この端末にそのまま',
  blocked: `小窓を開けなかった。もう一度押すか、ブラウザで開き直してください`,
  unsupported: 'このブラウザではログインできない。Chrome や Safari などのブラウザで開き直してください',
  domain: 'いまはログインできない（公開先の設定がまだ）。記録は、この端末にそのまま',
  net: '通信できなかった。つながる所で、もう一度',
  other: 'ログインできなかった。時間をおくか、ブラウザで開き直してください',
  mismatch: 'ログイン中とは別のアカウントだった。同じアカウントを選んでください',
};
// 気になる事（cloud.note） → 出す文
const NOTE = {
  net: 'いまは通信できない。記録は端末にある。つながったら保存する',
  denied: 'クラウドに断られた。ログアウトして、ログインし直してください',
  other: '保存できなかった。記録は端末にある。あとで、もう一度ためす',
  newer: 'クラウドの記録は、新しい版のゲームで保存された物。ページを読み直してください',
  broken: 'クラウドの記録を読めなかった。上書きはしていない',
  big: '記録が大きすぎて、クラウドに保存できない',
  expired: 'ログインが切れた。もう一度ログインすると、つづきから保存する',
  gone: 'クラウドの記録は消されていた。この端末の記録は、そのまま',
};
const NO_ROOM = '端末に保存できなかったので、何も変えていない（ブラウザの保存の空きを確かめてください）';
// 自作ステージのほうの、気になる事（cloud.stages.note） → 出す文
const STAGE_NOTE = {
  net: NOTE.net,
  denied: '作ったステージの保存を、クラウドに断られた。端末には残っている',
  other: '作ったステージを、クラウドに保存できなかった。端末には残っている。あとで、もう一度ためす',
  newer: 'クラウドのステージは、新しい版のゲームで保存された物。ページを読み直してください',
  big: '大きすぎて、クラウドに保存できないステージがある。この端末だけに残っている',
  full: 'この端末の保存がいっぱいなので、クラウドのステージを受け取れない',
};

export function createAccountScene(app) {
  // mode：main／wait（小窓を開いている）／ask（どちらを使うか）／keep（控えへ戻す確認）／erase・relogin（消す確認）／busy（待つだけ）
  let mode = 'main', menu = null, sig = '', msg = '', bad = false, live = false, visit = 0, ready = null, busy = '', auto = false, later = false, turn = 0, retry = null, from = '';
  const leave = () => (from ? app.go(from) : app.go('home', auto ? { later: true } : { open: 'settings', at: 'アカウント' }));
  const tell = (t, isBad = false) => { msg = t; bad = isBad; };
  const set = (m) => { mode = m; sig = ''; };
  const ask = (m) => { tell(''); set(m); }; // 確かめる画面へ。前の知らせは消す

  // 記録が入れかわったあと：使うキャラの絵がまだ無ければ、読み終わるまで待つ（絵が無いまま始めると、残念院さんになるため。menus.js の swapped と同じ）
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
  const login = () => popup(() => cloud.login(), (r) => { tell(r ? LOGIN[r] || LOGIN.other : 'ログインした', !!r && r !== 'closed'); set('main'); });
  let next = 'main'; // 待ったあとに出す画面
  async function wait(text, fn) {
    const mine = visit;
    busy = text; set('busy');
    const r = await fn();
    if (!live || mine !== visit) return;
    if (r) tell(r, true);
    set(next); next = 'main';
  }
  const erase = () => wait('消している…', async () => {
    const r = await cloud.remove();
    if (r === 'again') { next = 'relogin'; tell(''); return ''; }
    if (r === 'expired') return NOTE.expired;
    if (r === 'denied' && !cloud.removing) return 'クラウドに断られたので、まだ消していない。ページを読み直して、もう一度「消す」を押してください'; // 開いたままの古い版は、新しいルールに断られることがある
    if (r) return cloud.removing ? '最後まで消せなかった。通信できる所で、もう一度「消す」を押してください' : (LOGIN[r] || '消せなかった。時間をおいて、もう一度');
    tell('アカウントと、クラウドの記録を消した。この端末の記録は残っている');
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
    if (mode === 'busy') return [{ label: '待っています…', disabled: true }, ...(busy.startsWith('消し') ? [] : [back])];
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
    const no = { label: 'やめる', onPick: () => set('main') };
    if (mode === 'keep') return [no, { label: '控えの記録へ戻す', onPick: () => { if (cloud.restore()) swapped('控えの記録へ戻した'); else { tell('戻せなかった。何も変えていない', true); set('main'); } } }];
    if (mode === 'erase') return [no, { label: 'アカウントと記録を消す', onPick: erase }];
    if (mode === 'relogin') return [no, { label: 'Google でログインし直して消す', onPick: () => popup(() => cloud.reauth(), (r) => { if (r) { tell(LOGIN[r] || LOGIN.other, r !== 'closed'); set('main'); } else erase(); }) }];
    const page = new URL('privacy.html', location.href).href;
    const policy = { label: 'プライバシーポリシー', sub: '別のタブで開く', onPick: () => { const mine = visit; openPage(page, () => live && mine === visit).then((t) => { if (t && live && mine === visit) tell(t, true); }); } };
    const kept = keep ? [{ label: '選ばなかった記録へ戻す', sub: `${when(keep.at)} の控え`, onPick: () => ask('keep') }] : [];
    if (!cloud.on) {
      const first = ready === null ? { label: 'Google でログイン', sub: '準備中…', disabled: true }
        : ready ? { label: 'Google でログイン', onPick: login } : { label: 'もう一度つなぐ', sub: 'つながらない', onPick: prepare };
      return [first, ...kept, policy, back];
    }
    const idle = { label: 'アカウントと記録を消す', sub: cloud.removing ? '途中で止まっている' : 'クラウドだけ', onPick: () => ask('erase') };
    if (cloud.removing) return [idle, policy, back];
    return [
      // 選ぶまでは保存を止めているので、「いま保存する」の代わりに出す
      cloud.due() === 'ask' ? { label: 'どちらの記録を使うか選ぶ', onPick: () => { later = false; set('ask'); } }
        : { label: 'いま保存する', sub: cloud.waiting ? 'まだの分がある' : '保存ずみ', onPick: () => wait('保存している…', async () => { const n = await cloud.saveNow(); const bad = NOTE[n] || STAGE_NOTE[cloud.stages.note] || ''; if (!bad && !cloud.waiting) tell('保存した'); return bad; }) },
      // ランキングに載るか（src/cloud-rank.js）。記録に入るので、どの端末でも同じになる
      { label: `ランキングに載る：${save.data.profile.hide ? 'いいえ' : 'はい'}`, sub: '名前・成績の公開', onPick: () => { const on = save.data.profile.hide; cloud.rank.show(on); tell(on ? 'ランキングに載るようにした' : 'ランキングから消す。ほかの人には見えなくなる'); } },
      ...kept, policy,
      { label: 'ログアウト', sub: '記録は端末に残る', onPick: () => wait('ログアウトしている…', async () => { const left = await cloud.logout(); tell(left ? 'ログアウトした。ランキングからは、まだ消えていない。つぎにログインしたときに消す' : 'ログアウトした。記録は、この端末に残っている', left); return ''; }) },
      idle, back,
    ];
  }
  function refresh() {
    const list = rows(), s = `${mode}|${list.map((r) => `${r.label}/${r.sub || ''}/${r.disabled ? 1 : 0}`).join('|')}`;
    if (s === sig && menu) return;
    const old = menu && menu.items[menu.index], sameMode = sig.split('|')[0] === mode;
    sig = s;
    const cancel = mode === 'main' || mode === 'wait' ? leave : mode === 'busy' ? undefined : mode === 'ask' ? list[0].onPick : () => set('main');
    menu = createMenu(app, list, { x: 90, y: 132, w: 500, lineH: 56, onCancel: cancel });
    const i = sameMode && old ? list.findIndex((r) => r.label.split('：')[0] === old.label.split('：')[0] && !r.disabled) : -1; // 「：」のうしろは、押すと変わる所
    if (i >= 0) menu.index = i;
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
    [['話（全員で）', (o) => `${o.stages} / ${STAGES.length}`], ['レベル', (o) => o.lv], ['金貨', (o) => o.coins], ['金の印（全員）', (o) => o.seals], ['称号', (o) => o.medals], ['景品', (o) => o.prizes]].forEach(([n, f], i) => {
      const y = PY + 108 + i * 37;
      g.textAlign = 'left'; g.font = `800 19px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText(n, PX + 24, y, cx[0] - PX - 32); // スマホの幅では、長い名前を列の手前で縮める
      g.textAlign = 'center'; g.font = `900 24px ${NUM}`; g.fillStyle = '#fff';
      g.fillText(String(f(s.local)), cx[0] + cw / 2, y + 1); g.fillText(String(f(s.cloud)), cx[1] + cw / 2, y + 1);
    });
    text(g, [['選ばなかったほうは、この端末に控えとして残る（控えは1つ。前の控えとは入れかわる）', DIM, 16]], PY + 332);
  }
  function drawPanel(g) {
    if (mode === 'ask') { drawAsk(g); return; }
    const list = [];
    if (mode === 'busy') list.push([busy, '#ffd84a', 24]);
    else if (mode === 'wait') list.push(['小窓で、Google にログインしてください', '#ffd84a', 22], ['小窓が出ないときは「もう一度 小窓を開く」。ログインしなくても、今までどおり遊べる', DIM, 18]);
    else if (mode === 'keep') {
      const k = cloud.keep();
      if (k) list.push([`${when(k.at)} の控えへ戻す`, '#ffd84a', 24], [`控え：${k.sum.stages}話・レベル ${k.sum.lv}・金貨 ${k.sum.coins}`], [`いま：${cloud.outline().stages}話・レベル ${cloud.outline().lv}・金貨 ${cloud.outline().coins}`], [`いまの記録が、かわりに控えになる${cloud.on ? '。クラウドにも、戻した記録を保存する' : ''}`, DIM, 18]);
    } else if (mode === 'erase') list.push(['アカウントと、クラウドの記録・ステージを消しますか？', RED, 22], [`消すと、元には戻せない。${cloud.id ? `ID ${cloud.id} も無くなり、登録し直すと新しい番号になる` : 'ほかの端末では、つづきを受け取れなくなる'}`], ['この端末の記録とステージは残る', DIM, 18]);
    else if (mode === 'relogin') list.push(['もう一度ログインが要る', '#ffd84a', 24], ['消す前に、本人かどうかを確かめる。まだ、何も消していない'], ['配信中は注意：小窓に、メールアドレスが出ることがある', DIM, 18]);
    else if (cloud.on) {
      const o = cloud.outline(), s = cloud.stages;
      list.push([cloud.id ? `● ログイン中　ID ${cloud.id}` : '● ログイン中', GREEN, 24], [cloud.at ? `最後に保存した時刻：${when(cloud.at)}` : 'ゲームの記録は、まだ保存していない'], [`いまの記録：${o.stages}話・レベル ${o.lv}・金貨 ${o.coins}`], [`作ったステージ：${s.kept} / ${STAGE_MAX}本を保存${s.mine > s.kept ? `（この端末だけの物 ${s.mine - s.kept}本）` : ''}`]);
      if (cloud.removing) list.push(['消している途中で止まっている。「アカウントと記録を消す」を、もう一度押してください', RED, 18]);
      else if (NOTE[cloud.note]) list.push([NOTE[cloud.note], RED, 18]);
      else if (cloud.due() === 'ask') list.push(['別の端末で進んだ記録がある。どちらを使うか選ぶまで、保存を止めている', RED, 18]);
      else if (STAGE_NOTE[s.note]) list.push([STAGE_NOTE[s.note], RED, 18]);
      else list.push(['記録とステージが変わると、自動で保存する。別の端末でログインすると、続きから遊べる', DIM, 18]);
      if (!cloud.removing && cloud.rank.state === 'hide') list.push(['ランキングには、載っていない', DIM, 18]);
    } else {
      list.push(['ログインすると、記録と、作ったステージをクラウドに保存できる。別の端末でも、続きから遊べる'], ['ログインすると、プレイヤー名・アイコン・アカウントID・成績が、ランキングで、ログインした人に見える（設定で、載らないようにもできる）', '#fff3c4', 18], ['ログインしなくても、今までどおり遊べる', DIM, 18], ['配信中は注意：ログインの小窓に、メールアドレスが出ることがある', DIM, 18]);
      if (NOTE[cloud.note]) list.unshift([NOTE[cloud.note], RED, 18]);
      if (inApp(navigator.userAgent || '', !!navigator.standalone)) list.unshift([OPEN_OUT, RED, 18]);
      if (ready === false) list.unshift(['いまはつながらない。ゲームは、このまま遊べる', RED, 18]);
    }
    if (msg && mode !== 'busy' && mode !== 'wait') list.unshift([msg, bad ? RED : GREEN, 20]);
    panel(g);
    text(g, list, PY + 44);
  }

  return {
    // p.back：もどる先の場面（ランキングから来たとき）
    // p.auto：題名の画面から、別の端末で進んだ記録のことで来た（終わったら題名へ戻る）
    enter(p) {
      live = true; visit += 1; auto = !!(p && p.auto); from = (p && p.back) || ''; later = false; menu = null; tell(''); next = 'main'; set('main'); ready = cloud.ready ? true : null;
      prepare(); refresh(); app.audio.bgm('title');
    },
    exit() { live = false; },
    touchHide: () => (mode === 'busy' ? 'pad' : ''),
    update() {
      if (mode === 'main') {
        const d = cloud.due();
        if (d === 'take' && !later) { if (cloud.take()) swapped('クラウドの記録の、つづきから'); else { later = true; tell(NO_ROOM, true); } }
        else if (d === 'ask' && !later) set('ask');
        else if (auto && !d) { leave(); return; }
      } else if (mode === 'ask' && cloud.due() !== 'ask') set('main');
      if (!live) return;
      refresh(); menu.update(app.input);
    },
    draw(g) {
      if (!menu) return;
      backdrop(g);
      heading(g, mode === 'ask' ? 'どちらの記録を使う？' : 'アカウント');
      g.save(); tracking(g, 0); drawPanel(g); g.restore();
      menu.draw(g);
    },
  };
}
