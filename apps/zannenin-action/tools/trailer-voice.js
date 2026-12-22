// 「ボイス実装」の紹介ムービーの中身（版 0.7.2。2026-12-22）。撮る仕組みは tools/trailer.js。
// 使い方（ゲームを開いたブラウザのコンソール。受け口 tools/frame-receiver.mjs を先に起動しておく）:
//   await import('/tools/trailer.js'); await import('/tools/trailer-voice.js');
//   await trailerVoice('voice-pv-a');   // 撮り始める → outputs/zannenin-action-trailer/voice-pv-a.mp4
//   await trailerStep();                // done が true になるまで、1回ずつ順に呼ぶ
// できるもの：映像（<名前>.mp4）、効果音（<名前>-se.wav）、声だけ（<名前>-voice.wav）。曲と混ぜる手順は README の「紹介動画を撮る」。
// 声が鳴っている間は、台詞の字幕が出る（台詞は tools/voice-lines.mjs）。並び・秒数はすべて仮。
// 扉と締めの絵は題名画面の絵、題字「ボイス実装！」は、このムービーのために作ったロゴ（tools/trailer-art/voice-072/news.png。指示文は prompts/trailer-news-072-voice.md）。
import { VOICE_LINES } from './voice-lines.mjs';

const KV = '/assets/ui/title-kv.jpg', NEWS = '/tools/trailer-art/voice-072/news.png', LOGO = '/assets/ui/logo-title.png';
const VEIL = '18,10,40';

export const PLAN_VOICE = [
  // 扉：題名画面の絵に、題字。声で始める
  { still: { img: KV, fx: 1, fy: 0.12, zoom0: 1, zoom1: 1.07, veil: VEIL,
    layers: [
      { img: LOGO, x: 180, y: 84, w: 250, at: 0.2 },
      { img: NEWS, x: 350, y: 300, w: 600, at: 0.5 },
      { text: '残念院さんが、しゃべります', x: 350, y: 478, size: 40, at: 1.1 },
    ] }, sec: 4.0, voice: [{ at: 1.2, name: 'start2' }] },
  // 話の始まり → 打撃の掛け声・連撃の節目
  { stage: 's1', sec: 7, voice: [{ at: 0.5, name: 'start1' }] },
  // ボスの登場 → 必殺技1
  // （ボスの登場の声は、場面の準備の間に鳴って控えに入らないので、ここで鳴らす）
  { stage: 's3', boss: true, sec: 7.5, sp: 3.0, bannerMax: 1.6, noIntro: true, voice: [{ at: 0.9, name: 'boss', pri: 4 }] },
  // 必殺技2（敵の多い所で）
  { survival: true, sec: 6.5, sp: 1.4, spUp: true },
  // アイテム
  // （声が次の声に切られないよう、間を広く取り、ダッシュもしない。敵が落とすアイテムで順が変わるので、敵も出さない）
  { stage: 's1', sec: 6.5, noIntro: true, noDash: true, noFoes: true, at: 3, items: [{ type: 'ramen', dx: 240, at: 0.2 }, { type: 'tea', dx: 780, at: 0.2 }, { type: 'tarako', dx: 1340, at: 0.2 }] },
  // ピンチ → お茶の時間
  { stage: 's12', boss: true, sec: 7, skip: 2.8, hp: 0.5, hits: [{ at: 1.0, frac: 0.3 }], sp: 2.8, spDown: true, gauge: 100, noIntro: true },
  // やられる → 再開
  { stage: 's3', boss: true, sec: 6.5, skip: 2.8, hp: 0.1, lives: 2, hits: [{ at: 0.9, frac: 0.5 }], gauge: 0, noIntro: true },
  // 奥義 → ボス撃破
  { stage: 's15', boss: true, sec: 7.5, skip: 2.8, ult: 0.5, bossHp: 0.2, noIntro: true },
  // ゴール → 結果画面
  { stage: 's1', sec: 7.5, goal: 6, noIntro: true },
  // 締め
  { still: { img: KV, fx: 1, fy: 0.12, zoom0: 1.1, zoom1: 1.03, veil: VEIL,
    layers: [
      { img: LOGO, x: 340, y: 230, w: 470, at: 0.25 },
      { text: 'Ver.0.7.2　ボイス実装！', x: 340, y: 410, size: 40, at: 0.7, color: '#ffd84a' },
      { text: 'ブラウザでそのまま遊べます', x: 340, y: 474, size: 34, at: 1.0 },
      { text: 'zanneninsan.github.io/CharactorCameoPJ/zannenin/action/', x: 340, y: 534, size: 19, at: 1.3 },
    ], fadeOut: 0.6 }, sec: 4.4 },
  // おまけ：ゲームオーバーの見出しの声
  { gameover: true, sec: 3.4 },
];

// 声の長さを測る（字幕を消す時刻に使う）
async function voiceDurations(names) {
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new AC(1, 1, 48000), out = {};
  for (const n of names) {
    try { out[n] = (await ctx.decodeAudioData(await (await fetch(`/assets/audio/voice-trim/${n}.mp3`)).arrayBuffer())).duration; } catch { /* 測れなければ、見つもりの長さで出す */ }
  }
  return out;
}

// 技をすべて覚えた状態で撮る（昇天十字・お茶の時間を出すため）。撮り終わると、記録は元へ戻る。
window.trailerVoice = async (name = 'voice-pv', opt = {}) => {
  const subs = {};
  for (const l of VOICE_LINES) subs[l.id] = l.line;
  const voiceDur = await voiceDurations(Object.keys(subs));
  return window.trailerStart(name, opt.plan || PLAN_VOICE, { allSkills: true, subs, voiceDur, splitVoice: true, ...opt });
};
