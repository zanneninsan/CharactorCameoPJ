// 自作ステージの一覧と、共有コードのよみこみの画面。文言はすべて仮。
import { THEMES, normalizeLevel } from '../level.js';
import { lintRaw, lintLevel } from '../stage-check.js';
import { BODY } from '../fonts.js';
import { createMenu } from '../ui.js';
import { listUserLevels, loadUserLevel, decodeShare, userStages, STAGE_MAX } from '../userlevels.js';
import { askText } from '../dialog.js';
import { cloud } from '../cloud.js';
import { backdrop, heading } from '../ui/screen.js';

export function createUserLevelsScene(app) {
  let menu = null, note = '', live = false, stamp = 0, held = 0, asking = false;   // live：この場面が出ている間だけ true。stamp：一覧を作ったときの番号。asking：貼り付けの窓を開いている
  const toHome = () => app.go('home', { at: 'user' });
  function build() {
    const list = listUserLevels();
    stamp = userStages.stamp; held = list.filter((lv) => lv.mine).length;
    const items = list.map((lv) => ({
      label: lv.name,
      sub: `${THEMES[lv.theme] ? THEMES[lv.theme].name : ''}　${lv.w}×${lv.h}${lv.away ? '　クラウドにはまだ無い' : ''}`,
      onPick: () => {
        const level = loadUserLevel(lv.id);
        if (level) app.go('play', { level, from: 'user', onExit: () => app.go('userlevels') });
      },
    }));
    items.push({ label: '共有コードを貼ってあそぶ', onPick: async () => {
      const mine = menu;
      // 指を離す前に「戻る」でホームへ出たら、窓を開かない（exit では menu が変わらないので、live も見る）
      const here = () => live && menu === mine;
      asking = true;
      const code = await askText('自作ステージをよみこむ', { notes: ['共有コード・共有URL・ステージのJSONの、どれかを貼る。'], check: (t) => (t.trim() ? '' : 'まだ何も入っていない'), still: here }).finally(() => { asking = false; });
      if (!code || !here()) return;
      try {
        const level = await decodeShare(code); // 共有コード・共有URL・ステージのJSON のどれでもよい
        if (!here()) return;
        // 形や置き方に だめな所があれば、始める前に知らせる（直すのは、ステージ工房の「共有」と「検査」で）
        const start = () => app.go('play', { level, from: 'share', onExit: () => app.go('userlevels') });
        const errs = [...lintRaw(level), ...lintLevel(normalizeLevel(level))].filter((x) => x.lv === 'error');
        if (!errs.length) { start(); return; }
        note = `だめな所が ${errs.length}つ（${errs[0].text.slice(0, 22)}）。ステージ工房で読み込むと、くわしく見られる。`; app.audio.sfx('ui_cancel');
        menu.items = [{ label: 'このまま あそぶ', sub: `だめな所 ${errs.length}つ`, onPick: start }, ...menu.items.filter((x) => x.label !== 'このまま あそぶ')]; menu.index = 0; menu.scroll = 0;
      } catch (e) { note = `読めませんでした：${String(e?.message || '形がちがいます').slice(0, 60)}`; app.audio.sfx('ui_cancel'); }
    } });
    items.push({ label: 'ステージをつくる', onPick: () => app.go('editor') });
    items.push({ label: 'もどる', onPick: toHome });
    // 8行までは、そのまま並べる。入りきらないときは、ものがたりの一覧と同じ、大きな送りの ▲▼ を置く（下の知らせの文に掛からないよう、行は7つ）
    menu = createMenu(app, items, { x: 90, w: 760, onCancel: toHome, ...(items.length > 8 ? { y: 176, lineH: 56, maxRows: 7, nav: 'bands' } : { y: 150, lineH: 58 }) });
    if (!list.length) note = 'まだ保存したステージがありません。「ステージをつくる」から作れます。';
  }
  return {
    quick: true,
    enter() { live = true; note = ''; build(); cloud.visit(); app.audio.bgm('title'); },
    exit() { live = false; },
    update() {
      // クラウドのステージが届いた：選んでいた行のまま、一覧を作り直す（貼り付けの窓が開いている間は、待つ）
      if (stamp !== userStages.stamp && !asking) {
        const { label } = menu.items[menu.index], { scroll } = menu;
        note = ''; build();
        menu.index = Math.max(0, menu.items.findIndex((r) => r.label === label)); menu.scroll = Math.max(0, Math.min(scroll, menu.items.length - menu.maxRows));
      }
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, '自作ステージ', `${held} / ${STAGE_MAX}本`);
      menu.draw(g);
      g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillText(note, 90, 680);
    },
  };
}
