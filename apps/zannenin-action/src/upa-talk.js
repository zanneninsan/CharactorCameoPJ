// 第一章のラスボス「うーぱ」との掛け合い（第十九話。戦う前と、勝ったあと）。2026-12-25 追加
// 一枚絵の上に台詞が順に出て、ゲームの時間は進まない。送り方・声の鳴らし方は talk.js（一押しで次の台詞へ、「とばす」でまるごと）。
// 声があるのは、うーぱ・残念院さん（魔法少女も同じ人）・エリセの行だけ（VOICED。prologue-lines.js）。名前は talk_upa_<キャラ>_<before|after>_<何行めか>。
// 台詞・演じ方は tools/voice-lines.mjs。文を変えたら、声も直す（tools/check-talk-voice.mjs が、文と声の食い違いを見る）。
//
// 台詞は、すべてゲームの中だけの仮（公式設定ではない）。筋は、物語の導入（prologue-lines.js）の続き：
//   ラーメン屋の「ぬるぬる」は、うーぱが散歩に出していた「うちの子たち」 → ぶつかる → 連れて帰ってもらい、いっしょにラーメンへ。
// うーぱの決まり（ユーザー指定）：語尾は「うぱ」。クールで、ちょっぴり毒舌。
//
// 【キャラを足すとき】EXCHANGES に、キャラのID（characters.js の id）で before 5行・after 5行を足す。無ければ common が出る。
//   1行目はうーぱで、交互に話す。1行は全角25字まで（tools/check-upa-talk.mjs が見る）。書き足したら python tools/build-fonts.py と、うーぱの行の声
import { W } from './level.js';
import { BODY } from './fonts.js';
import { VOICED, VOICE_LATER } from './prologue-lines.js';
import { TALK_HEAD, TALK_HINT, createTalk, skipBox, drawTalkFoot, talkName, talkFace } from './talk.js';

export const UPA = 'うーぱ';
export const EXCHANGES = {
  oto: {
    before: [
      '……その子、さっきからこっちを見てるうぱ。',
      'ぬいだよ。ずっと、きみの声を聞いてたの。',
      'うちの子たちも、静かに聞いてたうぱ。',
      'じゃあ、みんなでお店の下からお引っ越ししよう？',
      '勝手に決めるなうぱ。ここがうちうぱ！',
    ],
    after: [
      '……強いのに、顔はちっとも変わらないうぱ。',
      'うん。ぬい、きみのとなりに座りたいって。',
      '……うちの子は、ちゃんと連れて帰るうぱ。',
      '席、取ってもらったよ。ラーメン、三人で分けよう。',
      'その子のぶんは、わたしが食べてあげるうぱ。',
    ],
  },
  common: {
    before: [
      '……だれうぱ。ここは、うちの子たちの家うぱ。',
      '町のぬるぬるは、ここから来ていたの？',
      '散歩に出しただけうぱ。水路はせまいうぱ。',
      'お店が休みで困ってる。片づけて、具にするね。',
      'うちの子を具にするとか、趣味わるいうぱ。',
    ],
    after: [
      '……負けたうぱ。ほめては、やらないうぱ。',
      'この子たち、もう町には出さないでほしいな。',
      'わかったうぱ。連れて帰るうぱ。',
      'じゃあ、お店も開くね。いっしょに、ラーメン行く？',
      '具がうちの子じゃないなら……行ってやるうぱ。',
    ],
  },
  zannenin: {
    before: [
      '……足音、うるさいうぱ。うちの子が起きたうぱ。',
      'あなたが、ぬるぬるの飼い主ですのね。',
      '散歩に出しただけうぱ。水路はせまいうぱ。',
      '片づけて、具にしてしまうつもりでしたの。',
      'うちの子を具にするとか、趣味わるいうぱ。',
    ],
    after: [
      '……負けたうぱ。ひらひらのくせに、生意気うぱ。',
      'この子たち、よく見ると……やはり苦手ですわ。',
      '正直すぎて、怒る気もしないうぱ。連れて帰るうぱ。',
      'では、お店も開きますわね。ご一緒に、ラーメンでも。',
      '具がうちの子じゃないなら……行ってやるうぱ。',
    ],
  },
  mahou: {
    before: [
      '……だれうぱ。その棒、まぶしいうぱ。',
      '町のぬるぬるを、片づけにまいりましたの。',
      'うちの子に、さわりもしないで言ううぱ？',
      'ええ。離れたまま、具にしてしまいますわ。',
      '趣味わるいうぱ。その棒、ぬるぬるにしてやるうぱ。',
    ],
    after: [
      '……負けたうぱ。でも、結局さわってたうぱ。',
      'あれは、杖ですわ。さわったのは、杖ですの。',
      'うちの子、その棒が気に入ったみたいうぱ。',
      '……町へ出さないのでしたら、たまに光らせますわ。',
      '約束うぱ。そのあとは、ラーメンもつけるうぱ。',
    ],
  },
  erise: {
    before: [
      '……声が大きいうぱ。水路にひびくうぱ。',
      'ひびくんだ！　ここ、いい会場だね。',
      'ほめてないうぱ。うちの子が起きたうぱ。',
      'じゃあ、お店が休みなのは、この子たちのせい？',
      '散歩くらい、好きにさせるうぱ。静かにするうぱ。',
    ],
    after: [
      '……負けたうぱ。耳に残る歌うぱ。めいわくうぱ。',
      'ふふっ。それ、ほめてるよね？',
      'うちの子が、勝手に覚えたうぱ。……連れて帰るうぱ。',
      '待って待って。このあと、打ち上げのラーメンだよ？',
      '……具がうちの子なら、すぐ帰るうぱ。',
    ],
  },
  hanabi: {
    before: [
      '……また、変なのが来たうぱ。',
      'ラスボスの部屋だ！　手前に、鐘もあったもんね。',
      'ボスじゃないうぱ。ここに住んでるだけうぱ。',
      'でも、町のぬるぬるは、きみの手下でしょ？',
      '手下じゃなくて、うちの子うぱ。……ゲーム脳うぱ。',
    ],
    after: [
      '……負けたうぱ。スタンプ1個のために、ばかうぱ。',
      'えっ、なんで知ってるの！？　あと1個なんだよ！',
      'カード、落としてたうぱ。うちの子が拾ったうぱ。',
      'ありがとう！　じゃあ、いっしょに押しに行こう！',
      '……替え玉は、わたしのうぱ。',
    ],
  },
  nike: {
    before: [
      '……だれうぱ。すすだらけで、入ってくるなうぱ。',
      'はじめまして。ぬるぬるの発生元を、調べに来ました。',
      'さっきも来たうぱ。二回目の「はじめまして」うぱ。',
      '記録が、ありました。前回は、入口で爆発しています。',
      'うちの子の散歩より、よっぽど迷惑うぱ。',
    ],
    after: [
      '……負けたうぱ。そっちも、まっ黒こげうぱ。',
      '1,883回目の……あれ？　勝ちましたか、私。',
      '自分で調べるうぱ。うちの子は、連れて帰るうぱ。',
      'お店が開きます。ラーメンの調査、ごいっしょに。',
      '……具だけは、先に調べておくうぱ。爆発は無しうぱ。',
    ],
  },
  vanilla: {
    before: [
      '……だれうぱ。なにも、頼んでないうぱ。',
      'お届けものです！　町からの、苦情ひと箱。',
      '受け取らないうぱ。散歩に出しただけうぱ。',
      'じゃあ、持ち帰り。ぬるぬるも、いっしょにね。',
      'うちの子は、荷物じゃないうぱ！',
    ],
    after: [
      '……負けたうぱ。人参に、負けたうぱ。',
      '受け取りの、はんこをお願いします！',
      '手がぬるぬるで、押せないうぱ。',
      'じゃあ、代わりに。ラーメン、いっしょに行く？',
      '……人参ぬきなら、行ってやるうぱ。',
    ],
  },
  non: {
    before: [
      '……猫うぱ。うちの子が寝たから、静かにするうぱ。',
      'はい。でも、ひとりだけ起きてるみたいです。',
      '……散歩に行きたい子うぱ。水路はせまいうぱ。',
      'その散歩で、上のお店がずっと休みなんです。',
      '知らないうぱ。猫は、家で丸くなってるうぱ。',
    ],
    after: [
      '……負けたうぱ。静かな猫が、いちばんこわいうぱ。',
      '起こしてしまいました。……すみません。',
      'その音で、また寝たうぱ。町の子も、連れて帰るうぱ。',
      'お店、また開きますね。ラーメン、一緒にどうですか。',
      '……猫舌でも、待ってやらないうぱ。',
    ],
  },
  fio: {
    before: [
      '……だれうぱ。その子、うちの子を見てるうぱ。',
      'フィオです。ぬるぬるの発生源を、確認します。',
      '発生源じゃないうぱ。うちの子の散歩うぱ。',
      '散歩の経路が、町まで広がっています。',
      'うにまで来たうぱ。みんな、帰るうぱ！',
    ],
    after: [
      '……負けたうぱ。光る窓、まぶしいうぱ。',
      'データの展開は、完了しました。帰り道を表示します。',
      'うちの子を、ちゃんと連れて帰るうぱ。',
      'では、お店へ戻りましょう。うにも一緒です。',
      'うにまで食べないなら、行ってやるうぱ。',
    ],
  },
  niku: {
    before: [
      '……だれうぱ。ひとりだけ、絵がちがううぱ。',
      '大鹿ニクだ。私は、もとからこうだぜ。',
      '目が、チカチカするうぱ。帰るうぱ。',
      '町のぬるぬるの件で、会見をひらきたい。',
      '質問は、受けつけないうぱ。つまみ出すうぱ。',
    ],
    after: [
      '……負けたうぱ。顔が、一回も動かなかったうぱ。',
      '中では、わりと慌ててたぜ。マジかって。',
      'うちの子は、連れて帰るうぱ。写真は返すうぱ。',
      'フリー素材だ、飾ってくれ。ラーメン、行くか？',
      '……具が、うちの子じゃないなら。おごりうぱ。',
    ],
  },
};
// 台詞が出る時刻（秒）と、ぜんぶの長さ。次の台詞は、前の台詞を読み終えるころに出る
const AT = [0.4, 3.6, 7.0, 10.4, 13.8];
export const TALK_LEN = 17.4;
// うーぱの顔（hud-face のコマ。0 ふつう・1 にやり・2 いてて・3 こまり）。台詞の順
const FACES = { before: [0, 0, 1], after: [2, 3, 1] };
const PICS = { before: 'talk-before', after: 'talk-after' };
const HEAD = { before: 'ぬるぬるの地下水路', after: '勝負のあと' };

const has = (id) => id !== 'common' && Object.prototype.hasOwnProperty.call(EXCHANGES, id);
const own = (id) => (has(id) ? EXCHANGES[id] : EXCHANGES.common);
// 声の名前（声の無い人の行と、既定の文、まだ録っていないキャラは、空）
const voiceOf = (id, scene, i) => (has(id) && !VOICE_LATER.includes(id) && VOICED.includes(i % 2 ? id : 'upa') ? `${TALK_HEAD}upa_${id}_${scene}_${i + 1}` : '');
// そのキャラの掛け合い：[開始の秒, 話す人（'upa' か 'me'）, 台詞, うーぱの顔, 声の名前]
export function talkLines(id, scene) {
  return own(id)[scene].map((s, i) => [AT[i], i % 2 ? 'me' : 'upa', s, FACES[scene][i >> 1], voiceOf(id, scene, i)]);
}

const clamp = (x) => Math.max(0, Math.min(1, x));

// audio：app.audio。img：名前から一枚絵を返す関数（assets.img）。player：自機（characters.js の1件）。key：うーぱの絵の置き場所
export function createUpaTalk(audio, img, player, key = 'upa/') {
  const color = '#ffb7d5';
  const talk = createTalk(audio);
  const voices = (name) => talkLines(player.id, name).map((l) => l[4]);
  let scene = '', lines = [], pointer = null, afterBgm = false;
  talk.speaker.warm(voices('before'));
  const done = { before: false, after: false };

  function begin(name) {
    if (done[name] || scene) return;
    done[name] = true; scene = name; lines = talkLines(player.id, name);
    talk.speaker.warm(voices(name));
    talk.begin(lines.map((l) => ({ at: l[0], voice: l[4] })), TALK_LEN);
  }
  // 掛け合いの間は true（play.js は、その間ほかを進めない）。press：押されている物（talk.js の readPress）
  function update(dt, press) {
    if (!scene) return false;
    if (press && press.pointer) pointer = press.pointer;
    const going = talk.update(dt, press);
    // クリアの短い曲のあとが無音にならないよう、結果画面の曲を先に流す（結果画面へ移っても、頭から鳴り直さない）
    if (scene === 'after' && !afterBgm && (talk.t > 0.8 || !going)) { afterBgm = true; audio.bgm(audio.hasBgm('result') ? 'result' : 'title'); }
    if (going) return true;
    // 済んだ声は手放して、勝ったあとの分を読んでおく（戦っている間に読み終わる）
    talk.speaker.drop(voices(scene));
    if (scene === 'before') talk.speaker.warm(voices('after'));
    scene = '';
    return false;
  }
  function text(g, str, x, y, size, col, align = 'left', width = 1120) {
    g.textAlign = align; g.font = `700 ${size}px ${BODY}`; g.fillStyle = col; g.fillText(str, x, y, width);
  }
  function draw(g) {
    if (!scene) return;
    const t = talk.t;
    g.save(); g.textBaseline = 'alphabetic';
    g.fillStyle = '#0b0716'; g.fillRect(0, 0, 1280, 720);
    const pic = img(key + PICS[scene]);
    if (pic) {
      // 頭が切れないよう、上の帯のすぐ下に、絵の上の端を合わせる。すこしずつ寄る
      const s = Math.max(1280 / pic.width, 720 / pic.height) * (1 + Math.min(TALK_LEN, t) * 0.003), w = pic.width * s, h = pic.height * s;
      g.globalAlpha = clamp(t / 0.35);
      g.drawImage(pic, 640 - w / 2, scene === 'before' ? 50 : 40, w, h);
      g.globalAlpha = 1;
    }
    const grad = g.createLinearGradient(0, 300, 0, 720);
    grad.addColorStop(0, 'rgba(14,8,26,0)'); grad.addColorStop(0.66, 'rgba(14,8,26,0.92)'); grad.addColorStop(1, '#0b0716');
    g.fillStyle = grad; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = 'rgba(14,8,26,0.92)'; g.fillRect(0, 0, 1280, 64);
    text(g, HEAD[scene], 50, 42, 24, color);
    const line = lines[talk.i];
    if (line) {
      const [since, who, words, faceNo] = line, upa = who === 'upa';
      const pic1 = talkFace(upa ? { key } : player, img), face = pic1 && pic1.im, frame = upa ? faceNo : 0, x = face ? 191 : 70;
      g.globalAlpha = clamp((t - since) * 6);
      if (face) {
        const cs = pic1.size;
        g.save(); g.beginPath(); g.arc(114, 574, 56, 0, Math.PI * 2); g.clip();
        g.drawImage(face, (frame % 2) * cs, Math.floor(frame / 2) * cs, cs, cs, 58, 518, 112, 112);
        g.restore();
        g.strokeStyle = upa ? color : '#fff3c4'; g.lineWidth = 3; g.beginPath(); g.arc(114, 574, 56, 0, Math.PI * 2); g.stroke();
      }
      text(g, upa ? UPA : talkName(player), x, 549, 26, upa ? color : '#fff3c4');
      text(g, words, x, 613, 37, '#fff', 'left', 1200 - x);
      g.globalAlpha = 1;
    }
    drawTalkFoot(g, { box: skipBox(W), pointer, ready: talk.ready, hint: TALK_HINT, n: talk.n, i: Math.max(0, talk.i) });
    g.restore();
  }
  return { begin, update, draw, pause: (v) => talk.pause(v), skipTalk() { talk.stop(); }, get talking() { return talk.busy; }, // skipTalk：まるごと飛ばす（ポーズのメニュー）
    destroy() { talk.stop(); talk.speaker.drop([...voices('before'), ...voices('after')]); },
    get busy() { return !!scene; }, get scene() { return scene; } };
}
