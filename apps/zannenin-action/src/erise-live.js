// 対バン専用。演出中はプレイ時間・当たり判定を進めない。
import { POP, BODY } from './fonts.js';

const songs = ['FRAME011', '薄明Refrain', 'ワガママナアンコール'];
const tint = ['#6bfff2', '#d6afff', '#ffb5d4'];
const files = ['frame', 'refrain', 'encore'];
const clamp = x => Math.max(0, Math.min(1, x));
// 曲ごとの音量の倍率。曲は、ゲームの音の経路へつないで鳴らす（audio.media）。つながないと、最後のコンプレッサーを通らず、
// ゲームの曲よりずっと小さく聞こえる（2026-12-25 ユーザーの指摘）。数字は、音量をぜんぶ 100% にして audio.meter で測って決めた：
// ゲームの曲は約 -20.7 dBFS、ライブの曲は主役なので 3 dB ほど大きい -17 dBFS 前後（3曲とも、20・60・100秒の所の平均）。
// 元のファイルは順に -23.7・-14.6・-15.1 LUFS と大きさがばらばらなので、倍率もばらばら。3曲目は、MVで流れる歌い出しが
// 静かなので、少し大きめにしてある（歌い出し 約 -18.5、サビ 約 -14）。
// 曲を差し替えたら測り直す（README「音の大きさを測る」）。
const gain = [2.8, 0.66, 1.1];
// 経路へつなげなかったとき（音の用意ができていない・対応していないブラウザ）：要素の volume で鳴らす（1 が上限）
const plain = [1, 0.7, 0.75];
// 自機の側の台詞（開演・2曲目の前に2つ・アンコールの前）。キャラの口調が既定に合わないときは、ここへ足す。
// 字幕の出る時刻は相手の台詞と共通なので、長さを大きく変えない。残念院さんの文は、ゲームの中だけの仮（2026-12-25）。
const REPLY = {
  default: ['十秒。……って言ったら、そこで終わっちゃう？', '……今の顔、初めて見た。', 'うん。そっちの歌も、聴かせてよ。', '……もう一回。'],
  zannenin: ['十秒ですわ。……と申しましたら、そこで終わりますの？', '……今のお顔は、初めて見ましたわ。', 'ええ。そちらの歌も、聴かせてくださいな。', '……もう一回、ですわ。'],
};
REPLY.mahou = REPLY.zannenin;
// 飛ばす操作を受けるまでに、何も押さずにいる秒数（連打の途中で体力の境を越えても、掛け合いが消えないように）
const QUIET = 0.5;
// ブラウザの外（tools/headless-duel.mjs）では、音と動画の代わりに、何もしない物を使う
const dummy = () => ({ play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {}, currentTime: 0, readyState: 0, paused: true, volume: 1 });

export function createEriseLive(audio, img, player) {
  const me = player.id === 'erise' ? 'エリセ（あなた）' : player.name;
  const say = REPLY[player.id] || REPLY.default;
  const lines = [
    [[0, 'エリセ', 'ねえ、何秒あれば私のこと、好きになってくれる？'],
     [3.4, me, say[0]],
     [7, 'エリセ', 'ふふっ。じゃ、十一秒目も見てて。']],
    [[0, me, say[1]],
     [2.6, 'エリセ', '見えちゃった？　笑ってないときの私。'],
     [5.6, me, say[2]]],
    [[0.7, 'エリセ', '……ありがとうございました。'],
     [4.2, me, say[3]],
     [6.3, '客席', 'アンコール！　アンコール！'],
     [9.1, 'エリセ', '……もう。みんな、ワガママなんだから。'],
     [12.4, 'エリセ', 'でもね。いちばん歌いたいの、私だ。']]
  ];
  const duration = [10.5, 8.6, 15.7];
  const real = typeof Audio === 'function' && typeof HTMLMediaElement === 'function';
  const video = real ? document.createElement('video') : dummy();
  video.muted = true; video.playsInline = true; video.loop = true;
  video.preload = 'none'; video.src = 'assets/erise-live/encore.mp4';
  // 同じ要素を使い続け、曲の切替時にもユーザー操作による再生許可を保つ。
  const track = real ? new Audio() : dummy();
  track.loop = true;
  let phase = 0, t = 0, mode = '', elapsed = 0, paused = false, ended = false;
  let blocked = false, fallback = false, active = false, waiting = 0, quiet = 0;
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
    if (!phase) return;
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
    active = false; track.pause(); video.pause();
  }
  function begin(n) {
    if (ended || n <= phase) return;
    stop(); audio.stopBgm(0.35);
    phase = n; t = elapsed = waiting = quiet = 0; mode = 'talk';
    fallback = blocked = false;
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
  function update(dt, skip = false) {
    if (ended || !phase || stopped()) return false;
    t += dt;
    // 飛ばす：しばらく何も押していない所からの一押しだけを受ける
    const armed = quiet >= QUIET;
    if (skip) quiet = 0; else quiet += dt;
    skip = skip && armed;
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
    if (mode === 'talk') {
      if (skip || t >= duration[phase-1]) startSong();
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
      g.globalAlpha = .74; g.drawImage(video,307,68,666,374); g.globalAlpha = 1;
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
    const color = tint[phase-1];
    g.save(); g.textBaseline = 'alphabetic';
    if (mode === 'talk') {
      const last = phase === 3;
      const line = lines[phase-1].filter(a => t >= a[0]).at(-1);
      g.fillStyle = '#070815'; g.fillRect(0,0,1280,720);
      const pic = last ? (t<9.1?'cutin-defeat':'cutin-ultimate') : phase===2?'cutin-special':'title-kv';
      g.globalAlpha = last && t>3 && t<9.1 ? Math.max(.09,1-(t-3)) : .92;
      cover(g,img('erise/'+pic),1+t*.004); g.globalAlpha = 1;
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
      text(g,last && t<9.1?'LIVE   /   FINISH':'LIVE   /   0'+phase+'    '+songs[phase-1],50,43,24,color);
      if (line) {
        const [since,who,words] = line;
        const side = who === 'エリセ' ? 'erise/' : player.key;
        const face = who === '客席' || last && who === 'エリセ' ? null : img(side+'hud-face');
        const x = face ? 191 : 70;
        g.globalAlpha = clamp((t-since)*6);
        if (face) { g.save(); g.beginPath(); g.arc(114,574,56,0,Math.PI*2); g.clip(); const frame = phase === 1 && who === 'エリセ' ? 1 : 0; g.drawImage(face,frame*face.width/2,0,face.width/2,face.height/2,58,518,112,112); g.restore(); }
        text(g,who,x,549,26,color);
        text(g,words,x,613,37,'white','left',1200-x);
      }
      g.globalAlpha=1; g.fillStyle=color; g.fillRect(0,716,1280*clamp(t/duration[phase-1]),4);
    } else if (mode === 'movie') {
      g.fillStyle='#070815'; g.fillRect(0,0,1280,720);
      if (video.readyState>=2) cover(g,video);
      else { cover(g,img('erise/cutin-ultimate')); lights(g,t,1); }
    } else if (active) {
      if (phase===3) lights(g,elapsed,.65);
      if (blocked || (fallback && elapsed < 5)) {
        g.fillStyle='#0b0b20e8'; g.fillRect(26,185,399,54);
        text(g,blocked?'タップで楽曲を再生':fallback?'音源を読み込めませんでした':'♪  '+songs[phase-1],46,221,23,color,'left',360);
      }
    }
    if (mode) {
      // 飛ばせるようになるまで（押す手を止めてから QUIET 秒）は、薄く出す
      // 置き場所は右下（右上は、スマホのポーズと全画面のボタンが重なる）
      g.globalAlpha=quiet >= QUIET ? .9 : .35; g.fillStyle='#080816cf'; g.fillRect(1018,664,239,39);
      text(g,'攻撃・タップでスキップ',1137,691,20,'white','center');
    }
    g.restore();
  }
  function destroy() {
    ended=true; stop(); document.removeEventListener('visibilitychange',sync);
    for (const ev of UNLOCK) window.removeEventListener(ev,unlock);
    for (const m of [track,video]) { m.removeAttribute('src'); m.load(); }
    if (line) { line.close(); line = null; }
  }
  return { begin,update,draw,backdrop,destroy,stop,
    pause(v) { paused=v; sync(); },
    get phase(){return phase;}, get busy(){return !!mode;},
    ratio(r){return clamp(phase===3?r*4:phase===2?(r-.25)*4:(r-.5)*2);}
  };
}
