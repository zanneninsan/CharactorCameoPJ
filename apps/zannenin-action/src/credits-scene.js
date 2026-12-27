// クレジットの画面。ホームの左上と、設定の「クレジット」から開く（ほかの画面からは app.go('credits', { back: { scene, params }, at: キャラなどの id })）。2026-12-26 追加。
// 出す物は src/credits-list.js の creditSections('credits')＝制作者が、ここへ出してよいと返事をした項目だけ。見た目・文言は仮。
// 行：作品の名前（右に、活動名・公式の決まりで要る明記・開けるページ）。リンクが2つ以上か、活動名もあるときは、リンクごとに行を分ける。
// 外のページを開く行には、印が付く（ext。src/ui.js の extMark）。
import { W } from './level.js';
import { drawFrame } from './assets.js';
import { BODY } from './fonts.js';
import { createMenu, padEdge, btnEdge } from './ui.js';
import { backdrop, heading } from './ui/screen.js';
import { openPage } from './share.js';
import { creditSections } from './credits-list.js';
import { CHARACTERS, HIDDEN_CHARS, BASE_STAND_H } from './characters.js';
import { RIVALS, rivalStage } from './dex-rivals.js';
import { save } from './save.js';
import { playerScale, idleFrame, lookReady, loadLook } from './player-look.js';

const NOTE = '制作者から「載せてよい」と返事をもらった物だけを、載せています。';

// まだ会っていない相手役（かくしキャラ）は、名前を先に見せない（図鑑と同じ）
const secret = (r) => r.role === 'character' && HIDDEN_CHARS.some((c) => c.id === r.id) && !RIVALS.some((x) => x.art === r.id && rivalStage(x.id, save.data) > 0);

// 1つの作品の行。open(url)：ページを開く
export function creditRows(r, open) {
  const by = r.names.length ? `${r.kind === 'キャラクター' ? '制作' : r.kind}：${r.names.join('・')}` : '', links = r.links;
  const say = (l) => `${l.label}を開く`, go = (l) => (l ? () => open(l.url) : undefined);
  if (!by && links.length === 1 && !r.note) return [{ label: r.work, sub: say(links[0]), ext: links[0].url, r, onPick: go(links[0]) }];
  return [
    { label: r.work, sub: by || r.note, ext: links[0] && links[0].url, r, onPick: go(links[0]) },
    ...(by && r.note ? [{ label: `　${r.note}`, r }] : []),
    ...links.map((l) => ({ label: `　${say(l)}`, ext: l.url, r, onPick: go(l) })),
  ];
}

export function createCreditsScene(app) {
  let menu = null, back = null, msg = '', t = 0, seq = 0, last = null;
  const leave = () => app.go(back.scene, back.params);
  const open = (url) => {
    const at = seq;
    openPage(url, () => at === seq).then((why) => { if (at === seq) msg = why; });
  };
  return {
    touchHide: () => 'pad', // 一覧は、行と ▲▼ をじかに押せる
    enter(p) {
      back = (p && p.back) || { scene: 'home', params: { at: 'credits' } };
      msg = ''; t = 0; seq += 1; last = null;
      const items = creditSections('credits').map((s) => ({ ...s, rows: s.rows.filter((r) => !secret(r)) })).filter((s) => s.rows.length)
        .flatMap((s) => [{ label: s.title, head: true, disabled: true }, ...s.rows.flatMap((r) => creditRows(r, open))]);
      items.push({ label: 'もどる', onPick: leave });
      const long = items.length > 8;
      menu = createMenu(app, items, { x: 90, w: 760, onCancel: leave, ...(long ? { y: 186, lineH: 62, maxRows: 6, nav: 'bands' } : { y: 122, lineH: 62 }) });
      const i = p && p.at ? items.findIndex((x) => x.r && x.r.id === p.at) : -1;
      if (i >= 0) { menu.index = i; menu.scroll = Math.max(0, Math.min(items.length - menu.maxRows, i - 1)); }
      app.audio.bgm('title');
    },
    exit() { seq += 1; },
    update(dt) {
      t += dt;
      const it = menu.items[menu.index], c = it && it.r && it.r.role === 'character' && CHARACTERS.find((x) => x.id === it.r.id);
      if (c && c !== last) { last = c; if (app.heavyReady && !lookReady(c)) loadLook(c); } // 立ち姿の絵だけ（遊ぶための絵は読まない）。読めなければ、出さないだけ
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'クレジット');
      // 右に、選んでいる行のキャラの立ち姿（いつもの待機の絵）
      if (last && lookReady(last)) {
        g.fillStyle = 'rgba(21,18,23,0.6)'; g.beginPath(); g.ellipse(1060, 664, 130, 15, 0, 0, Math.PI * 2); g.fill();
        const f = idleFrame(last, t); drawFrame(g, last.key + f.sheet, f.frame, 1060, 660, playerScale(f.sheet, last, f.frame) * 2 * Math.sqrt(BASE_STAND_H / last.standH));
      }
      menu.draw(g);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 16px ${BODY}`; g.fillStyle = msg ? '#9dffb0' : 'rgba(255,243,196,0.75)';
      const x = Math.max(90, Math.round(padEdge(app, 682, 706)));
      g.fillText(msg || NOTE, x, 702, Math.min(W - 40, btnEdge(app, 682, 706)) - x);
    },
  };
}
