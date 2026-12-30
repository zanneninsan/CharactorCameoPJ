// 布教所（技と強化を授かる、記録を消す）の画面。文言はすべて仮。
import { assets, drawFrame } from '../assets.js';
import { DISP, BODY, tracking } from '../fonts.js';
import { createMenu } from '../ui.js';
import { save, skillsOf, priceOf } from '../save.js';
import { comma } from '../rank-score.js';
import { checkMedals } from '../records.js';
import { playerScale, menuFit } from '../player-look.js';
import { currentChar, skillName, skillDesc } from '../characters.js';
import { say } from '../voice.js';
import { cloud } from '../cloud.js';
import { backdrop, heading } from '../ui/screen.js';

export function createShopScene(app) {
  let menu = null, back = 'home', note = '', asking = false;
  // 買いものや強化で取れた称号を、ひとことで知らせる
  function medalNote() {
    const got = checkMedals();
    if (got.length) { save.store(); note += `　称号「${got.map((m) => m.name).join('」「')}」`; app.audio.sfx('medal'); }
  }
  function build(keep) {
    const skills = skillsOf(currentChar(assets));
    const items = skills.map((sk) => {
      const have = save.skill(sk.id);
      const full = have >= sk.max, price = priceOf(sk, have);
      return {
        label: skillName(currentChar(assets), sk) + (sk.max > 1 ? `　${have}/${sk.max}` : ''),
        // 段で上がる強化は、つぎの1段の お代（段ごとに高くなる）
        sub: full ? '習得済み' : `${sk.max > 1 ? 'つぎの段　' : ''}金貨 ${comma(price)}`,
        subShort: full ? '済み' : `金貨 ${comma(price)}`,
        sk,
        disabled: false,
        onPick: () => {
          if (full) { note = 'もう覚えている。'; app.audio.sfx('ui_cancel'); return; }
          if (save.data.coins < price) { note = `金貨が あと ${comma(price - save.data.coins)}枚 足りない。`; app.audio.sfx('ui_cancel'); return; }
          save.data.coins -= price; save.learn(sk.id, have + 1); save.store();
          app.audio.sfx('levelup'); say(currentChar(assets), 'buy'); note = `「${skillName(currentChar(assets), sk)}」を授かった。`;
          medalNote();
          build(menu.index);
        },
      };
    });
    items.push({ label: 'さいしょからやり直す（記録を消す）', sk: { name: '記録を消す', desc: '全キャラのレベル・技・金貨・記録を消す。\n選ぶと、確認の画面が出る。' }, onPick: () => askReset(menu.index) });
    items.push({ label: 'もどる', onPick: () => app.go(back) });
    menu = createMenu(app, items, { x: 90, y: 118, w: 640, lineH: Math.min(45, Math.floor(585 / items.length)), shortAll: true, onCancel: () => app.go(back) });
    if (keep != null) menu.index = keep;
  }
  // 記録を消す前の確認。ブラウザのダイアログ（window.confirm）は使わない：全画面が解け、スマホでは、押している途中で
  // 開くために「離した」が届かず、そのあと どこを触っても同じ確認が出つづけた（2026-12-23 の報告。src/dialog.js の頭の説明）。
  // 「やめる」を先頭に置く：同じ場所をもう一度押しても（決定の二度押し・同じ行の二度タップ）、記録は消えない。
  function askReset(at) {
    const done = (msg) => { asking = false; note = msg; build(at); };
    asking = true; note = '記録を消すと、元には戻せない。';
    menu = createMenu(app, [
      { label: 'やめる', sub: '記録を残す', sk: { name: '記録を消しますか？', desc: 'いまの記録を、このまま残す。' }, onPick: () => done('やめた。記録はそのまま。') },
      { label: '記録をすべて消す', sub: '元に戻せない', sk: { name: '記録を消しますか？', desc: `全キャラのレベル・技・金貨・記録を消す。\n使うキャラと難しさは残る。${cloud.on ? '\nログイン中なので、クラウドの記録も消える。' : ''}` }, onPick: () => done({ '': '記録を消した。', moved: '別のタブで記録が変わっていたので、消さなかった。', room: '端末に保存できないので、消さなかった。' }[cloud.erase()]) },
    ], { x: 90, y: 118, w: 640, lineH: 45, onCancel: () => done('やめた。記録はそのまま。') });
  }
  return {
    // サブメニュー（確認の途中は出さない）。キャラクターの画面から戻るとき、戻り先（back）を持ったまま入り直す
    quick: () => (asking ? null : { params: { back } }),
    enter(p) { back = (p && p.back) || 'home'; asking = false; note = '技と力はキャラごと。金貨は全員で1つ。'; build(); app.audio.bgm('shop'); },
    exit() {},
    update() { menu.update(app.input); },
    draw(g) {
      backdrop(g);
      // いまのキャラの名前は、見出しの帯の札（サブメニュー）に出る。確認の途中は札が出ないので、ここに書く
      heading(g, asking ? '布教所　記録を消す' : '布教所', `${asking ? `${currentChar(assets).name}　` : ''}レベル ${save.data.lv}　金貨 ${comma(save.data.coins)}`);
      menu.draw(g);
      const it = menu.items[menu.index];
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(770, 130, 450, 200);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(770, 130, 450, 200);
      g.fillStyle = '#ffd84a'; g.font = `800 28px ${DISP}`; g.textAlign = 'left'; tracking(g, 3);
      g.fillText(it && it.sk ? skillName(currentChar(assets), it.sk) : '', 794, 176); tracking(g, 0);
      g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`;
      // 技の説明（キャラごとに中身が違う技は、そのキャラの説明。\n で2行）
      (it && it.sk ? skillDesc(currentChar(assets), it.sk) : '').split('\n').forEach((ln, i) => g.fillText(ln, 794, 214 + i * 27));
      g.fillStyle = asking ? '#ff9d8a' : '#9dffb0'; g.fillText(note, 794, 300, 408); // 称号も一緒に出ると長いので、札に収まるまで縮める
      // 立ち絵。頭が説明の札（下のへりは y=330）にかかるキャラは、かからない大きさまで詰める（札の下の行に、知らせの文が出るため）
      const C = currentChar(assets), sh = assets.sheet(`${C.skey}p-special`), bb = sh && sh.bbox && sh.bbox[6];
      let sc = playerScale('p-special', C, 6) * 1.9 * menuFit(C);
      if (bb && sh.ay - bb.y > 0) sc = Math.min(sc, (690 - 338) / (sh.ay - bb.y));
      drawFrame(g, `${C.skey}p-special`, 6, 1000, 690, sc);
    },
  };
}
