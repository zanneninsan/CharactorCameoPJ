// 対バン専用。演出中はプレイ時間・当たり判定を進めない。
import { W } from './level.js';
import { POP, BODY } from './fonts.js';
import { VOICED } from './prologue-lines.js';
import { drawVeil } from './movie-veil.js';
import { TALK_HEAD, TALK_HINT, QUIET, createTalk, skipBox, drawTalkFoot, talkName, talkFace } from './talk.js';

// 対バンの相手エリセの返事を、まだ録っていないキャラの id。掛け合い全体を文だけで出す。
// 声を録ったら消す（tools/check-talk-voice.mjs が知らせる）。
export const LIVE_VOICE_LATER = ['fio'];

const songs = ['FRAME011', '薄明Refrain', 'ワガママナアンコール'];
const tint = ['#6bfff2', '#d6afff', '#ffb5d4'];
const files = ['frame', 'refrain', 'encore'];
const MV = 'assets/erise-live/encore.mp4';
const clamp = x => Math.max(0, Math.min(1, x));
// 曲ごとの音量の倍率。曲は、ゲームの音の経路へつないで鳴らす（audio.media）。つながないと、最後のコンプレッサーを通らず、
// ゲームの曲よりずっと小さく聞こえる（2026-12-25 ユーザーの指摘）。数字は、音量をぜんぶ 100% にして audio.meter で測って決めた：
// ゲームの曲は約 -20.7 dBFS、ライブの曲は主役なので 3 dB ほど大きい -17 dBFS 前後（3曲とも、20・60・100秒の所の平均）。
// 元のファイルは順に -23.7・-14.6・-15.1 LUFS と大きさがばらばらなので、倍率もばらばら。3曲目は、MVで流れる歌い出しが
// 静かなので、少し大きめにしてある（歌い出し 約 -18.5、サビ 約 -14）。
// 曲を差し替えたら測り直す（README「音の大きさを測る」）。
const gain = [2.8, 0.66, 1.1];
// ガチャの景品（src/gacha-prizes.js の、曲と MV）が使う。i は 0〜2
export const liveSong = (i) => ({ name: songs[i], audio: `assets/erise-live/${files[i]}.mp3`, gain: gain[i] });
// 経路へつなげなかったとき（音の用意ができていない・対応していないブラウザ）：要素の volume で鳴らす（1 が上限）
const plain = [1, 0.7, 0.75];
// 掛け合いの台詞。キャラの id ごとに4場面（開演・2曲目の前・アンコールの前・勝ったあと）で、エリセの返事も変わる。色ちがいも同じ。
// 話す順と字幕の出る時刻は共通（下の dialogue）なので、長さを大きく変えない。無いキャラは common を使う。
// 送り方・声の鳴らし方は talk.js（一押しで次の台詞へ、「とばす」でまるごと。MV は台詞ではないので、前からの一押しで飛ぶ）。
// エリセは対戦相手と自機の両方に声がある。名前は talk_live_<キャラ>_<何場面めか>_<何行めか>。文を変えたら、声も直す（tools/check-talk-voice.mjs）。
// どの台詞も、ゲームの中だけの仮（公式設定ではない）。
const exchanges = {
  oto: [
    ['いちばん前の子、ちゃんと私のこと見えてる？',
     'ぬい、ずっとその顔で開演を待ってたよ。',
     'じゃあ、目が合ったまま始めよっか！'],
    ['今、ぬいの手がちょっと動いたよ。',
     '……もしかして、私と同じ振り？',
     'うん。おとが教えてもらったの、ぬいに。'],
    ['最後の曲、もう一度聴きたい人！',
     'はいっ！　ぬいのぶんも、もう片方の手！',
     'いちばん前から、二人ぶん届いたよ。',
     '今度はみんなで、手を振ってね！'],
    ['負けちゃった。最後まで、同じ顔だったね。',
     'でもね、ぬいの手、まだ振ってるよ。',
     '……そっか。じゃ、私も振り返す！',
     'これ、どっちも帰れなくなるやつだ。'],
  ],
  common: [
    ['ねえ、何秒あれば私のこと、好きになってくれる？',
     '十秒。……って言ったら、そこで終わっちゃう？',
     'ふふっ。じゃ、十一秒目も見てて。'],
    ['……今の顔、初めて見た。',
     '見えちゃった？　笑ってないときの私。',
     'うん。そっちの歌も、聴かせてよ。'],
    ['……ありがとうございました。',
     '……もう一回。',
     '……もう。みんな、ワガママなんだから。',
     'でもね。いちばん歌いたいの、私だ。'],
    ['……負けちゃった。最後の歌、届いた？',
     'うん。ほら、まだみんな歌ってる。',
     '……ほんとだ。私、もうマイク置いたのに。',
     'ちょっとだけ、このまま聴いてよっか。'],
  ],
  zannenin: [
    ['教祖さま。今日のライブ、何曲で満足してくれる？',
     '一曲で十分ですわ。ラーメンだって一杯で。',
     '言ったね？　替え玉、なしだよ？'],
    ['あの……替え玉の件、ご相談が。',
     'えっ、さっきの一曲で満足したんじゃ……。',
     'ええ。満足したから、もう一曲。'],
    ['……これで、ほんとにごちそうさま？',
     '替え玉、お願いしますわ！',
     'ふふっ。教祖さまったら、ワガママ！',
     'じゃあ、最後の一曲。熱いうちに召し上がれ！'],
    ['はぁ……負けたぁ。今度こそ、満足してくれた？',
     'ええ、大満足ですわ！　……あら？',
     '今の音、スピーカー？',
     '……わたくしのお腹ですわ。ラーメン、行きません？'],
  ],
  mahou: [
    ['ねえ、その杖ってペンライトにもなる？',
     'もちろんですわ。せっかくですし、星も降らせましょうか？',
     '待って待って！　主役、私だよね！？'],
    ['あら……杖の光が消えてしまいましたわ。',
     '……暗いと、客席の顔が見えなくて、ちょっと怖いな。',
     'では、わたくしの声を目印に。ここですわ！'],
    ['……真っ暗。ねえ、まだそこにいる？',
     'ここですわ！　もう一曲！',
     '……見える。こんなにたくさん、星が。',
     '今度は私が、みんなを照らす番だね！'],
    ['……負けちゃった。あれ、杖、まだ光らないの？',
     'ええ。杖はしまって、両手を空けましたの。',
     '……あっ。ずっと拍手してくれてたの、あなただ。',
     'ふふっ。今夜いちばん効いた魔法でしょう？'],
  ],
  hanabi: [
    ['はなびちゃん、その一枚だけ、なんで裏向きなの？',
     '切り札だからね。使うタイミングは、もう決めてるよ。',
     'じゃあ、出す前に決めちゃおっかな！'],
    ['あっぶな！　今の、ちょっと出しかけた！',
     'まだ温存するの？　次は本気でいくよ？',
     'うん。これ、勝つためのカードじゃないから。'],
    ['……結局、そのカード、見せてくれなかったね。',
     'ここで使うよ。アンコール！',
     'えっ、それ……手書き？　いつから持ってたの？',
     '……もうっ。そんなの、何回だって効いちゃうよ！'],
    ['負けたぁ……。ね、その切り札、私にくれない？',
     'いいよ！　けど、裏もちゃんと見てね。',
     '「次のライブも、最前列で」……もう予約してるの！？',
     'うん。今度は両手でペンライト振りたいし！'],
  ],
  nike: [
    ['来てくれたんだ！　前にも、会ったことあるよね？',
     'はじめまして、AIニケです。……記録を確認しますね。',
     '忘れちゃったの！？　じゃ、思い出させてあげる！'],
    ['記録、ありました。前回、泣いていました。……私が。',
     '……そっか。忘れても、残ってるんだ。',
     'はい。なので今日は、三か所に保存しています。'],
    ['……ねえ。この歌も、いつか忘れちゃう？',
     '忘れたら、また初めて聴けます。アンコール！',
     '……ずるいなあ、それ。',
     'じゃあ、何回目でも最高の「初めて」にしてあげる！'],
    ['負けたぁ……。今日のこと、ちゃんと保存した？',
     'はい！　保存先は……あれ？　どこでしょう。',
     'もう！　次は私から「はじめまして」って言うね。',
     '大丈夫です。手に「エリセさん」と書きました！'],
  ],
  vanilla: [
    ['その耳、いちばん後ろの席からでも見えるね！',
     'お届けものです。差出人は、客席のみんな。',
     'わ、なになに？　じゃあ、歌でお返しするね！'],
    ['今の声、耳の先までふるえた。',
     'ほんと？　じゃあ、もっと上まで届けるよ。',
     '受け取りました。……はんこ、どこに押す？'],
    ['ねえ。配達、まだ残ってたりする？',
     '残ってる。アンコールが、ひと箱。',
     'ふふっ。それ、いちばん欲しかったやつ。',
     'じゃあ、ここで開けちゃうね！'],
    ['負けちゃった。……箱の中、からっぽだ。',
     'ううん。帰り道のぶんが、まだ入ってる。',
     'え？　……あっ。人参だ。',
     '歌ったあとの、のどに。'],
  ],
  non: [
    ['あれ、そっちもマイク？　じゃあ、歌ってくれるんだ！',
     'いえ。今日は、聴きに来ただけです。',
     '聴くだけで済むかな？　絶対、歌いたくなるよ！'],
    ['歌い出す前の息、さっきより深いです。',
     '……そこまで聴こえてるの？　ちょっと、緊張してるかも。',
     '私もです。マイクを持つ手が、熱くて。'],
    ['最後の曲、終わっちゃった。……ねえ、どうだった？',
     'まだ、耳に残ってます。……もう一度。',
     'あんなに静かな声なのに、いちばん聴こえたよ。',
     'じゃあ次は、聴くだけじゃ済まないやつ、いくね！'],
    ['負けちゃったぁ。……でも最後の曲、口ずさんでたでしょ？',
     '……聴こえてましたか。',
     '聴こえてたよ！　次は、そっちの歌も聴かせて？',
     '……一曲だけなら。'],
  ],
  fio: [
    ['そのゴーグル、客席の色まで分かるの？',
     'はい。青い光が、多く観測されています。',
     'じゃあ、もっと青くしちゃおう！'],
    ['今の声、波形がきれいです。',
     '波形まで見てるの？　ちょっと照れるな。',
     '記録します。次の曲も、お願いします。'],
    ['アンコール！　データにも残してくれる？',
     '記録中です。うにも、よく聴いています。',
     'うにまで！？　じゃあ、特別に一曲！',
     '客席の反応が、上昇しています。'],
    ['負けちゃった。でも、反応はどうだった？',
     'とても良好です。もう一度、観測したいです。',
     'ふふっ。じゃあ、次のライブも来てね！',
     'はい。うにと予定を空けておきます。'],
  ],
  niku: [
    ['わっ、ひとりだけ実写！？　合成じゃないよね？',
     '本物だぜ。まわりが、ちょっとアニメなだけだ。',
     'じゃ、もっと強い光、浴びせちゃおっかな！'],
    ['今の光、会見のフラッシュより効いたぜ。',
     'なのに、顔が一ミリも動いてないんだけど！',
     '中では、わりと泣いてる。映らないだけだ。'],
    ['……ねえ。それ、楽しんでくれてる顔？',
     '後悔させねぇぞ。アンコール、任せた！',
     '……ふふっ。レンズに、客席がぜんぶ映ってる。',
     'じゃあ今度は、その顔、動かしてみせるね！'],
    ['負けたぁ……。あっ！　今、笑ったでしょ！',
     '……マジか。写ってたなら、好きに使ってくれ。',
     'やった！　次のポスター、これにするね。',
     '売れるぜ。……いや、売れないかもしれない。'],
  ],
  erise: [
    ['……鏡？　でも、そっちも左手にマイク……。',
     '私も左利きだもん。十秒の動画、覚えてる？',
     'うん。私が笑って、そこで終わり。'],
    ['あのあと私、ステップ間違えて転んだんだよ。',
     '……知ってる。転んだまま、笑いが止まんなくて。',
     'その顔、十秒じゃ入らなかったね。'],
    ['……また、ここで切られちゃうのかな。',
     '十一秒目、歌おうよ。',
     '……そっか。あの続きを、私が選んでいいんだ。',
     '今度は二人で！　……せーのっ！'],
    ['……負けちゃった。ねえ、今の私、どんな顔してた？',
     '見てなかった。私も一緒に歌ってたから。',
     '……ふふっ。じゃあ、誰も撮ってないんだ。',
     'うん。十一秒目からは、私たちだけの思い出。'],
  ],
};

const has = (id) => id !== 'common' && Object.prototype.hasOwnProperty.call(exchanges, id);
// 場面ごとの [出る時刻, 話す人, 台詞, 声の名前（声の無い人の行は、空）]
export function dialogue(player) {
  const me = player.id === 'erise' ? 'エリセ（あなた）' : talkName(player);
  const [open, awake, encore, after] = has(player.id) ? exchanges[player.id] : exchanges.common;
  const scenes = [
    [[0, 'エリセ', open[0]], [3.4, me, open[1]], [7, 'エリセ', open[2]]],
    [[0, me, awake[0]], [3, 'エリセ', awake[1]], [6.4, me, awake[2]]],
    [[0.7, 'エリセ', encore[0]], [4.2, me, encore[1]], [6.3, '客席', 'アンコール！　アンコール！'],
     [9.1, 'エリセ', encore[2]], [12.4, 'エリセ', encore[3]]],
    [[0, 'エリセ', after[0]], [3.5, me, after[1]], [6.8, 'エリセ', after[2]], [10.4, me, after[3]]],
  ];
  const route = has(player.id) ? player.id : 'common';
  const voiced = route !== 'common' && VOICED.includes(player.id);
  return scenes.map((rows, n) => rows.map((r, k) => {
    const speak = !LIVE_VOICE_LATER.includes(player.id) && (r[1] === 'エリセ' || (voiced && r[1] === me));
    return [...r, speak ? `${TALK_HEAD}live_${route}_${n + 1}_${k + 1}` : ''];
  }));
}

// ブラウザの外（tools/headless-duel.mjs）では、音と動画の代わりに、何もしない物を使う
const dummy = () => ({ play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {}, currentTime: 0, readyState: 0, paused: true, volume: 1 });

export function createEriseLive(audio, img, player) {
  const lines = dialogue(player);
  const duration = [10.5, 9.6, 15.7, 14.5];
  const talk = createTalk(audio), voices = (n) => (lines[n - 1] || []).map((l) => l[3]);
  talk.speaker.warm(voices(1));
  let pointer = null;
  const real = typeof Audio === 'function' && typeof HTMLMediaElement === 'function';
  const video = real ? document.createElement('video') : dummy();
  video.muted = true; video.playsInline = true; video.loop = true;
  video.preload = 'none'; video.src = MV;
  // 同じ要素を使い続け、曲の切替時にもユーザー操作による再生許可を保つ。
  const track = real ? new Audio() : dummy();
  track.loop = true;
  let phase = 0, t = 0, mode = '', elapsed = 0, paused = false, ended = false;
  let blocked = false, fallback = false, active = false, waiting = 0, quiet = 0, afterBgm = false;
  let line = null, lineTried = false; // 曲を、ゲームの音の経路へつないだ口（audio.media）。つなぐのは、はじめて鳴らすとき
  const stopped = () => paused || ended || document.hidden;
  // 曲を読めなかったとき：無音で戦わせず、いつもの対決の曲を流す
  function useFallback() {
    if (fallback || ended) return;
    fallback = true;
    if (active) audio.bgm(audio.hasBgm('rival') ? 'rival' : 'boss');
  }
  function play() {
    if (!active || stopped()) return;
    if (!fallback && real && !lineTried) { lineTried = true; line = audio.media ? audio.media(track, 'bgm') : null; setVolume(); }
    if (!fallback) track.play().catch(e => { if (e.name === 'NotAllowedError') blocked = true; else if (e.name !== 'AbortError') useFallback(); });
    if (phase === 3) video.play().catch(() => {});
  }
  function setVolume() {
    if (!phase || phase === 4) return; // 勝ったあと（4）は、ライブの曲を鳴らさない（gain・plain も3曲ぶんだけ）
    if (line) line.set(gain[phase-1]);
    else track.volume = clamp(audio.getVolume('master') * audio.getVolume('bgm') * plain[phase-1]);
  }
  function sync() {
    if (stopped()) { track.pause(); video.pause(); } else play();
  }
  function unlock() { if (blocked) { blocked = false; play(); } }
  // スマホは、指を離した時（pointerup・touchend）の操作でないと再生を許さないことがある
  const UNLOCK = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
  for (const ev of UNLOCK) window.addEventListener(ev, unlock);
  document.addEventListener('visibilitychange', sync);
  track.onerror = () => { if (phase && !ended) useFallback(); };
  function stop() {
    if (talk.busy) talk.stop();
    active = false; track.pause(); video.pause();
  }
  function begin(n) {
    if (ended || n <= phase) return;
    stop();
    if (n !== 4) audio.stopBgm(0.35);
    phase = n; t = elapsed = waiting = quiet = 0; mode = 'talk';
    fallback = blocked = false;
    talk.speaker.warm([...voices(n), ...voices(n + 1)]); // 次の場面の分も、戦っている間に読んでおく
    talk.begin(lines[n - 1].map((l) => ({ at: l[0], voice: l[3] })), duration[n - 1]);
    if (n === 4) return; // 勝ったあと：クリアの短い曲を鳴らし終えてから、結果画面の曲へつなぐ（update）
    track.src = 'assets/erise-live/' + files[n-1] + '.mp3';
    track.preload = 'auto';
    if (n === 3) { video.preload = 'auto'; video.load(); }
  }
  function startSong() {
    mode = phase === 3 ? 'movie' : '';
    t = quiet = 0; active = true;
    if (fallback) audio.bgm(audio.hasBgm('rival') ? 'rival' : 'boss');
    play();
  }
  // press：押されている物（talk.js の readPress）。act は、MV を飛ばす操作
  function update(dt, press) {
    if (ended || !phase || stopped()) return false;
    t += dt;
    if (press && press.pointer) pointer = press.pointer;
    // MV を飛ばす：しばらく何も押していない所からの一押しだけを受ける
    const act = !!(press && press.act), skip = act && quiet >= QUIET;
    if (act) quiet = 0; else quiet += dt;
    const talking = mode === 'talk' && talk.update(dt, press);
    if (mode === 'talk') t = talk.t;
    setVolume();
    if (active) {
      if (fallback || blocked) elapsed += dt;
      else {
        elapsed = track.currentTime;
        if (track.readyState < 3 || track.paused) waiting += dt; else waiting = 0;
      }
      if (phase === 3 && video.readyState >= 2 && !video.seeking && !fallback && !blocked &&
          Math.abs(video.currentTime - elapsed) > 0.22) video.currentTime = elapsed;
    }
    // クリアの曲は3秒で終わるので、会話が無音にならないよう、結果画面の曲を先に流す（結果画面へ移っても、頭から鳴り直さない）
    if (phase === 4 && !afterBgm && (t > 0.8 || !talking)) { afterBgm = true; audio.bgm(audio.hasBgm('result') ? 'result' : 'title'); }
    if (mode === 'talk') {
      if (!talking) {
        talk.speaker.drop(voices(phase));
        if (phase === 4) { mode = ''; return false; }
        startSong();
      }
      return true;
    }
    if (mode === 'movie') {
      if (skip || elapsed >= 17.8 || t > 21 || waiting > 3) { mode = ''; t = 0; }
      return true;
    }
    return false;
  }
  // 書体はゲームの物（src/fonts.js）。face に POP を渡すと、大きな掛け声の書体になる。
  function text(g, str, x, y, size, color, align = 'left', width = 1120, face = BODY) {
    g.textAlign = align; g.font = (face === BODY ? '700 ' : '') + size + 'px ' + face;
    g.fillStyle = color; g.fillText(str, x, y, width);
  }
  function cover(g, pic, zoom = 1) {
    if (!pic) return;
    const s = Math.max(1280/(pic.videoWidth || pic.width),720/(pic.videoHeight || pic.height))*zoom;
    const w = (pic.videoWidth || pic.width)*s, h = (pic.videoHeight || pic.height)*s;
    g.drawImage(pic,640-w/2,360-h/2,w,h);
  }
  function lights(g, time, strength) {
    g.save(); g.globalAlpha *= strength;
    for (let i=0;i<68;i++) {
      g.save(); g.translate(i*19,720-12*Math.sin(i*4)); g.rotate(.35*Math.sin(time*3+i*.6));
      g.fillStyle = i%4 ? '#70fff3' : '#ff94cf'; g.shadowColor = g.fillStyle; g.shadowBlur = 12;
      g.fillRect(-3,-30-15*Math.sin(i*7+time*3),6,44); g.restore();
    }
    g.restore();
  }
  function backdrop(g) {
    if (!active || mode || ended) return;
    g.save();
    if (phase === 3 && video.readyState >= 2) {
      g.fillStyle = '#10132d'; g.fillRect(303,64,674,382);
      g.globalAlpha = .74; g.drawImage(video,307,68,666,374); drawVeil(g,MV,video.currentTime,307,68,666,374); g.globalAlpha = 1;
    }
    for (let i=0;i<5;i++) {
      const x = i*320, end = x+230*Math.sin(elapsed*1.3+i);
      g.fillStyle = tint[phase-1]; g.globalAlpha = .08+.045*Math.sin(elapsed*4+i);
      g.beginPath(); g.moveTo(x,0); g.lineTo(end-110,650); g.lineTo(end+110,650); g.fill();
    }
    g.restore();
  }
  function draw(g) {
    if (ended || !phase) return;
    const color = phase === 4 ? '#ffe3b6' : tint[phase-1];
    g.save(); g.textBaseline = 'alphabetic';
    if (mode === 'talk') {
      const last = phase === 3;
      const line = lines[phase-1][talk.i];
      g.fillStyle = '#070815'; g.fillRect(0,0,1280,720);
      const pic = phase === 4 ? 'cutin-defeat' : last ? (t<9.1?'cutin-defeat':'cutin-ultimate') : phase===2?'cutin-special':'title-kv';
      g.globalAlpha = last && t>3 && t<9.1 ? Math.max(.09,1-(t-3)) : .92;
      cover(g,img('erise/'+pic),1+t*.004); g.globalAlpha = 1;
      if (phase === 4) {
        // 負けを認めたあとの笑顔へ。
        g.globalAlpha = clamp((t-5.9)/.9);
        cover(g,img('erise/title-kv'),1.04);
        g.globalAlpha = 1;
      }
      const grad = g.createLinearGradient(0,280,0,720);
      grad.addColorStop(0,'#08081a00'); grad.addColorStop(.69,'#08081aef'); grad.addColorStop(1,'#060814');
      g.fillStyle = grad; g.fillRect(0,0,1280,720);
      if (last) {
        lights(g,t,clamp((t-4.2)/3));
        if (t>6.3 && t<9.1) {
          g.globalAlpha = clamp((t-6.3)*2)*clamp((9.1-t)*2);
          text(g,'もう一回！',640,339,74,'#cafffd','center',1120,POP);
          g.globalAlpha = 1;
        }
      }
      g.fillStyle = '#090b1be6'; g.fillRect(0,0,1280,64);
      text(g,phase === 4 ? 'AFTER LIVE     /     終演後' : last && t<9.1?'LIVE   /   FINISH':'LIVE   /   0'+phase+'    '+songs[phase-1],50,43,24,color);
      if (line) {
        const [since,who,words] = line;
        const pic = who === '客席' || last && who === 'エリセ' ? null : talkFace(who === 'エリセ' ? { key: 'erise/' } : player, img), face = pic && pic.im;
        const x = face ? 191 : 70;
        g.globalAlpha = clamp((t-since)*6);
        if (face) { g.save(); g.beginPath(); g.arc(114,574,56,0,Math.PI*2); g.clip(); const cs = pic.size, frame = phase === 4 && since === 0 ? 2 : phase === 1 && who === 'エリセ' ? 1 : 0; g.drawImage(face,(frame%2)*cs,Math.floor(frame/2)*cs,cs,cs,58,518,112,112); g.restore(); }
        text(g,who,x,549,26,color);
        text(g,words,x,613,37,'white','left',1200-x);
      }
      g.globalAlpha=1;
      drawTalkFoot(g, { box: skipBox(W), pointer, ready: talk.ready, hint: TALK_HINT, n: talk.n, i: Math.max(0, talk.i) });
    } else if (mode === 'movie') {
      g.fillStyle='#070815'; g.fillRect(0,0,1280,720);
      if (video.readyState>=2) { cover(g,video); drawVeil(g,MV,video.currentTime); }
      else { cover(g,img('erise/cutin-ultimate')); lights(g,t,1); }
    } else if (active) {
      if (phase===3) lights(g,elapsed,.65);
      if (blocked || (fallback && elapsed < 5)) {
        g.fillStyle='#0b0b20e8'; g.fillRect(26,185,399,54);
        text(g,blocked?'タップで楽曲を再生':fallback?'音源を読み込めませんでした':'♪  '+songs[phase-1],46,221,23,color,'left',360);
      }
    }
    if (mode === 'movie') {
      // 飛ばせるようになるまで（押す手を止めてから QUIET 秒）は、薄く出す
      // 置き場所は右下（右上は、スマホのポーズと全画面のボタンが重なる）
      g.globalAlpha=quiet >= QUIET ? .9 : .35; g.fillStyle='#080816cf'; g.fillRect(1018,664,239,39);
      text(g,'攻撃・タップでスキップ',1137,691,20,'white','center');
    }
    g.restore();
  }
  function destroy() {
    ended=true; stop(); for (const n of [1, 2, 3, 4]) talk.speaker.drop(voices(n)); document.removeEventListener('visibilitychange',sync);
    for (const ev of UNLOCK) window.removeEventListener(ev,unlock);
    for (const m of [track,video]) { m.removeAttribute('src'); m.load(); }
    if (line) { line.close(); line = null; }
  }
  return { begin,update,draw,backdrop,destroy,stop,
    pause(v) { paused=v; talk.pause(v); sync(); },
    // 掛け合い（MV は含まない）を、まるごと飛ばす（ポーズのメニュー）
    skipTalk() { talk.stop(); },
    get talking() { return talk.busy; },
    get phase(){return phase;}, get busy(){return !!mode;},
    ratio(r){return clamp(phase===3?r*4:phase===2?(r-.25)*4:(r-.5)*2);}
  };
}
