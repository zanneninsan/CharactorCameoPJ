// 「魔法少女 残念院さん」の紹介ムービーの中身（版 0.7.0。2026-12-22）。撮る仕組みは tools/trailer.js。
// 使い方（ゲームを開いたブラウザのコンソール。受け口 tools/frame-receiver.mjs を先に起動しておく）:
//   await import('/tools/trailer.js'); await import('/tools/trailer-mahou.js');
//   await trailerMahou('mahou-pv-a');   // 撮り始める → outputs/zannenin-action-trailer/mahou-pv-a.mp4
//   trailerStep();                      // done が true になるまで、1回ずつ順に呼ぶ
// 見出し・並び・秒数はすべて仮。扉と締めの絵は、0.7.0 の告知バナーのために描き起こした絵（tools/ogp-art/0.7.0/）。
const KV = '/tools/ogp-art/0.7.0/kv.jpg', NEWS = '/tools/ogp-art/0.7.0/news.png', LOGO = '/assets/ui/logo-title.png';
const C = 'mahou';

export const PLAN_MAHOU = [
  // 扉：描き起こしの絵に、題字と名前
  { still: { img: KV, fx: 1, fy: 0.15, zoom0: 1, zoom1: 1.07, veil: '14,18,60',
    layers: [
      { img: LOGO, x: 170, y: 84, w: 250, at: 0.2 },
      { img: NEWS, x: 340, y: 300, w: 560, at: 0.5 },
      { text: '魔法少女 残念院さん', x: 340, y: 470, size: 46, at: 1.1 },
    ] }, sec: 3.6 },
  { chars: true, char: C, sec: 3.2 },
  { stage: 's1', char: C, sec: 6.5, ranged: true, noIntro: true, at: 14, cap: '結晶の弾は、敵をつらぬく' },
  { stage: 's5', char: C, sec: 6.5, glide: true, noIntro: true, cap: 'ジャンプ長押しで、ふわり降下' },
  { stage: 's3', boss: true, char: C, sec: 7, sp: 1.6, bannerMax: 1.2, noIntro: true, cap: '必殺技　まじかる満足波' },
  { stage: 's12', boss: true, char: C, sec: 7, sp: 1.6, spUp: true, bannerMax: 1.2, noIntro: true, cap: '必殺技　きらめき昇天' },
  { special: true, char: C, sec: 8.5, ult: 2.6, cap: 'スペシャルステージ　対バン！' },
  // 締め：同じ絵を引きで。本体のロゴと、番号・遊び方
  { still: { img: KV, fx: 1, fy: 0.15, zoom0: 1.1, zoom1: 1.03, veil: '14,18,60',
    layers: [
      { img: LOGO, x: 340, y: 230, w: 470, at: 0.25 },
      { text: 'Ver.0.7.0　新キャラ参戦！', x: 340, y: 410, size: 40, at: 0.7, color: '#bfe4ff' },
      { text: 'ブラウザでそのまま遊べます', x: 340, y: 474, size: 34, at: 1.0 },
      { text: 'zanneninsan.github.io/CharactorCameoPJ/zannenin/action/', x: 340, y: 534, size: 19, at: 1.3 },
    ], fadeOut: 0.6 }, sec: 4.2 },
];

// 技をすべて覚えた状態で撮る（二段跳びから、ふわり降下へつなぐため）。撮り終わると、記録は元へ戻る。
window.trailerMahou = (name = 'mahou-pv', opt = {}) => window.trailerStart(name, PLAN_MAHOU, { allSkills: true, ...opt });
