// ガチャの景品になる、プレイヤーのアイコンの表。2026-12-27 追加（ユーザー指定：「そこから更にアイコンを増やして、ガチャ景品にする」。ゲストの顔も使ってよい）。名前・段は仮。
// ここに書いた行は、アイコンの一覧（src/icons.js の ICONS）と、景品の表（src/gacha-prizes.js。景品の id は icon-<id>）の両方に入る。どちらにも、もう一度は書かない。
//
// 1行：[id, だれか, 名前, 段, need]
//   id     …… 英小文字・数字・ハイフンで26字まで。いちど出したら変えない（引いた人・選んだ人の記録に入る）。絵は assets/icons/<id>.webp
//   だれか …… キャラの id か、foe（敵）・boss（ボス）・item（小物）。公式の決まりで明記が要るキャラ（fanwork）なら、明記（note）が自動で付く
//   段     …… レア度（src/gacha-prizes.js の RARITY の番号。0〜3）
//   need   …… 先に見せない条件。うーぱの絵には、必ず 's19'
// 足すとき：tools/icons/icons.json に書いて絵を作る → ここに1行 → node --test tools/profile.test.mjs → node tools/check-gacha.mjs（README「ランキングとプロフィール」のアイコン）
import { hiddenChar } from './characters.js';

const THINGS = { foe: '敵', boss: 'ボス', item: '小物' };
const ROWS = [
  ['zan-point', 'zannenin', '天を指す', 1],
  ['zan-palm', 'zannenin', 'よく来ました', 1],
  ['zan-moon', 'zannenin', '夜風', 1],
  ['zan-down', 'zannenin', 'しょんぼり', 0],
  ['zan-calm', 'zannenin', 'にっこり', 2],
  ['zan-ramen', 'zannenin', '満足の一杯', 2],
  ['zan-mini-slime', 'zannenin', 'のってます', 2],
  ['zan-mini-sleep', 'zannenin', '毛布', 2],
  ['mahou-smile', 'mahou', 'いきますよ', 1],
  ['mahou-peace', 'mahou', 'ピース', 1],
  ['mahou-wink', 'mahou', 'ウインク', 2],
  ['mahou-oh', 'mahou', 'あら？', 2],
  ['mahou-mini-wand', 'mahou', 'ちび変身', 2],
  ['mahou-mini-sleep', 'mahou', '杖まくら', 2],
  ['erise-sing', 'erise', 'ひびけ', 1],
  ['erise-lemon', 'erise', 'レモンソーダ', 1],
  ['erise-laugh', 'erise', '大サビ', 1],
  ['erise-heart', 'erise', 'ファンサ', 1],
  ['erise-grin', 'erise', 'にっ', 2],
  ['erise-listen', 'erise', '音に浸る', 2],
  ['erise-mini-light', 'erise', '推し活', 2],
  ['erise-mini-heart', 'erise', 'ハート', 2],
  ['hanabi-card', 'hanabi', '勝負です', 1],
  ['hanabi-wow', 'hanabi', 'たまや', 1],
  ['hanabi-peace', 'hanabi', '満開', 1],
  ['hanabi-sulk', 'hanabi', 'まだまだ', 0],
  ['hanabi-hide', 'hanabi', 'ないしょ', 2],
  ['hanabi-pout', 'hanabi', 'むぅ', 2],
  ['hanabi-mini-card', 'hanabi', 'ちび札師', 2],
  ['hanabi-mini-senko', 'hanabi', '線香花火', 2],
  ['nike-imo', 'nike', '焼き芋', 1],
  ['nike-good', 'nike', '問題ありません', 0],
  ['nike-call', 'nike', 'おーい', 1],
  ['niku-tea', 'niku', 'ひと休み', 1],
  ['niku-photo', 'niku', '配布中', 1],
  ['niku-smile', 'niku', 'ごきげん', 1],
  ['oto-iruka', 'oto', 'いるか', 1],
  ['oto-nui', 'oto', 'ひとで付き', 1],
  ['oto-pair', 'oto', 'なかよし', 1],
  ['oto-hero', 'oto', '潮風', 1],
  ['vanilla-juice', 'vanilla', '人参ジュース', 1],
  ['vanilla-rainbow', 'vanilla', '虹を背に', 1],
  ['vanilla-floppy', 'vanilla', 'たれ耳', 0],
  ['vanilla-yay', 'vanilla', '配達完了', 1],
  ['fio-clock', 'fio', 'クロックアップ', 1],
  ['fio-uni', 'fio', 'うに', 1],
  ['fio-night', 'fio', '夜間観測', 1],
  ['non-shh', 'non', 'お静かに', 1],
  ['non-warm', 'non', 'あたたかい', 1],
  ['non-smile', 'non', '届きました', 1],
  ['non-moon', 'non', '音叉', 1],
  ['upa-glare', 'upa', 'じとー', 1, 's19'],
  ['upa-nap', 'upa', 'おひるね', 1, 's19'],
  ['upa-hug', 'upa', 'うちの子', 1, 's19'],
  ['upa-smirk', 'upa', 'くすっ', 2, 's19'],
  ['upa-cuddle', 'upa', 'ほおずり', 2, 's19'],
  ['upa-mini-tail', 'upa', 'しっぽ枕', 2, 's19'],
  ['upa-mini-slime', 'upa', 'のせられた', 2, 's19'],
  ['foe-slime', 'foe', 'ぬるぬる', 0],
  ['foe-octo', 'foe', 'タコ歩兵', 0],
  ['foe-puffer', 'foe', 'はりふぐ', 0],
  ['foe-clione', 'foe', 'クリオネ', 0],
  ['foe-jelly', 'foe', 'しびれクラゲ', 0],
  ['boss-kraken', 'boss', '大ぬるぬる', 1],
  ['boss-angler', 'boss', '大あんこう', 1],
  ['item-ramen', 'item', 'ラーメン', 0],
  ['item-kiku', 'item', '菊の花', 0],
  ['item-chest', 'item', '宝箱', 0],
  ['item-gacha', 'item', 'ガチャ機', 1],
];
export const GACHA_ICONS = ROWS.map(([id, of, name, r, need]) => {
  const c = THINGS[of] ? null : hiddenChar(of); // うーぱ（かくしキャラ）も、自機も
  return { id, name, img: `assets/icons/${id}.webp`, get: 'gacha', of, r, who: c ? c.name : THINGS[of], ...(need && { need }), ...(c?.fanwork && { note: c.fanwork }) };
});
