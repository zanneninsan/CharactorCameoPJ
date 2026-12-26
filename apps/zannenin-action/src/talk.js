// 台詞が順に出る場面（小話・掛け合い・ザンネーン博士）で、同じにする物。2026-12-25 追加
//   - 受け方：0.5秒なにも押していない所からの一押しだけ。一押しで「次の台詞へ」。右下の「とばす」で、まるごと飛ばす
//   - 声：台詞が出たら鳴らし、送る・とばすと すぐ止める。放っておいたときは、言い終わるのを待つ。ポーズの間は止めて、戻ったら その台詞を言い直す
// 使う所：prologue.js（小話）・dopa-doctor.js（博士）は Speaker だけ、upa-talk.js（うーぱ戦）・erise-live.js（対バン）は Talk（絵が時刻で動く場面）。
// 台詞の出る場面を足すときも、ここを使う（送り方と声の止め方を、場面ごとに変えない）。
import { W, H } from './level.js';
import { DISP, BODY, tracking, outlined } from './fonts.js';
import { voiceOpt } from './voice.js';
import { VOICE_HEAD } from './prologue-lines.js';
import { voiceOwner } from './characters.js';

// 小話のほかの台詞の声は、名前の頭をこれにそろえる（はじめには読まない印。main.js）。だれの行に声があるかは VOICED（prologue-lines.js）
export const TALK_HEAD = 'talk_';
// はじめには読まない声か（main.js が、声の登録で使う）：小話と、台詞の場面の声は、その場面に入ってから。キャラ専用の声は、選んでいる人の分だけ（voice.js の warmVoice）
export const lateVoice = (name) => name.startsWith(VOICE_HEAD) || name.startsWith(TALK_HEAD) || !!voiceOwner(name);
export const QUIET = 0.5;     // 一押しを受けるまでに、何も押さずにいる秒数（連打の途中で、台詞が流れてしまわないように）
const LATE = 2.5;             // 声の読み込みを待つ秒数（台詞が出てから、これより遅れたら、その台詞は文だけ）
const REST = 0.5;             // 言い終わってから、次へ進むまで（放っておいたとき）
const LONGEST = 14;           // 声を待つ上限（音が止まっている端末で、先へ進まなくならないように）
const BEFORE = 1.2;           // 前から鳴っている声（クリアの声など）が済むのを、はじめの台詞が待つ上限

// 選んだキャラが話すときの、名札と丸い顔。talkName・talkFace（1枚の顔の絵）を書いたキャラは、それで出す（自機と話す人が別のとき。おと＝話すのは いるか）
export const talkName = (c) => c.talkName || c.name;
export function talkFace(c, img) {
  const own = c.talkFace && img(c.key + c.talkFace), im = own || img(`${c.key}hud-face`);
  return im ? { im, size: own ? im.width : im.width / 2 } : null;
}

export const COARSE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
export const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
const SKIP = { y: H - 52, w: 132, h: 36 };
// 右下の「とばす」。right：右の端（スマホのメニューの画面では「決定」「戻る」の左＝btnEdge）
export const skipBox = (right = W) => ({ ...SKIP, x: Math.min(W - 24, Math.round(right)) - SKIP.w });

// 左下に「いま何番めか」、右下に案内と「とばす」。ready：いま押したら受けるか（受けない間は薄く）
export function drawTalkFoot(g, { box, pointer, ready, hint, n = 0, i = 0 }) {
  const on = !!pointer && inside(pointer, box), cy = box.y + box.h / 2;
  for (let k = 0; k < n; k += 1) { g.fillStyle = k === i ? '#ffd84a' : k < i ? 'rgba(212,167,44,0.8)' : 'rgba(255,243,196,0.28)'; g.save(); g.translate(100 + k * 24, cy); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); }
  g.save();
  g.textBaseline = 'middle';
  g.globalAlpha = ready ? 0.92 : 0.4;
  g.font = `700 16px ${BODY}`; g.textAlign = 'right';
  outlined(g, hint, box.x - 20, cy + 1, '#fff3c4', 4, 'rgba(14,10,20,0.9)');
  g.fillStyle = on ? 'rgba(74,58,30,0.92)' : 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 6); g.fill();
  g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#fff3c4'; g.font = `800 17px ${DISP}`; g.textAlign = 'left'; tracking(g, 2); g.fillText('とばす', box.x + 20, cy + 1); tracking(g, 0);
  for (const dx of [0, 14]) { const x = box.x + 88 + dx; g.beginPath(); g.moveTo(x, cy - 7); g.lineTo(x + 11, cy); g.lineTo(x, cy + 7); g.closePath(); g.fill(); }
  g.restore();
}

// 台詞の声。audio：app.audio（ブラウザの外の点検では、声の口が無いこともある）
export function createSpeaker(audio) {
  let name = '', want = false, said = false, age = 0, again = false, until = 0; // until：この台詞を言い終える時（age と同じ数え方）
  const mine = () => want || (said && age < until && audio.voiceLeft() > 0); // いま鳴っている（これから鳴る）のが、この台詞か。言い終えたあとの、技の掛け声などは ちがう
  const start = (opt) => { said = audio.voice(name, opt) === true; until = said ? age + audio.voiceLeft() : 0; };
  const quiet = () => { want = said = again = false; audio.stopVoice?.(); };
  return {
    warm(names) { if (voiceOpt.on) audio.warmVoices?.(names.filter(Boolean)); },
    drop(names) { audio.dropVoices?.(names.filter(Boolean)); },
    // 前の声を止めて、この声を言う（空なら止めるだけ）。読めていなければ、LATE 秒まで待つ
    say(n) { quiet(); name = n || ''; age = 0; want = !!name && voiceOpt.on; },
    stop: quiet,
    // この台詞だけを止める（ほかの声が鳴っていれば、そのまま）
    cut() { if (mine()) quiet(); else said = again = false; },
    tick(dt) {
      age += dt;
      if (!want) return;
      if (age > LATE || !audio.voiceReady) want = false;
      else if (audio.voiceReady(name)) { start({ pri: 6 }); want = false; }
    },
    // 遊びの途中のひとこと（おけいこの やり直し など）。ほかの声が鳴っていれば言わない（opt は audio.voice の物）。ポーズの扱いは say と同じ
    aside(n, opt) {
      if (want || !n || !voiceOpt.on || !audio.voiceReady?.(n)) return;
      const was = [name, said, age, until];
      name = n; age = 0; start(opt);
      if (!said) [name, said, age, until] = was;
    },
    // まだ言っているか（言い終わってから REST 秒までは true。これから言う・ポーズから戻って言い直すところも true）。放っておいたときに、次へ進むのを待つため
    get busy() { return want || (said && age < LONGEST && age < until + REST && audio.voiceLeft() > -REST); },
    // ポーズ：言いかけの声を止め、戻ったら はじめから言い直す（言い終えたあとに鳴っている、技の掛け声などには さわらない）
    pause(v) {
      if (v) { if (mine()) { quiet(); again = true; } } else if (again) { again = false; want = voiceOpt.on; age = 0; }
    },
  };
}

// 絵や照明が時刻で動く場面の、台詞の進め方。時刻 t は1本のままで、一押しで「次の台詞の時刻」へ進む（絵の流れは崩れない）。
// 放っておくと、書いてある時刻どおりに進む。声が言い終わらないうちは、次の台詞の手前で待つ。
// press：押されている物 { go：次へ（いま押された）, off：まるごと飛ばす（いま押された）, held：何か押している }
export function createTalk(audio) {
  const sp = createSpeaker(audio);
  let cues = [], end = 0, t = 0, i = -1, quiet = 0, wait = 0, on = false;
  const finish = () => { on = false; sp.stop(); return false; };
  return {
    speaker: sp,
    // list：[{ at：出る時刻, voice：声の名前（無ければ空） }]。len：ぜんぶの長さ
    begin(list, len) { cues = list; end = len; t = 0; i = -1; quiet = 0; wait = 0; on = true; },
    // 続いている間は true
    update(dt, press) {
      if (!on) return false;
      const { go = false, off = false, held = false } = press || {};
      const ready = quiet >= QUIET;
      if (go || off || held) quiet = 0; else quiet += dt;
      if (ready && off) return finish();
      const next = i + 1 < cues.length ? cues[i + 1].at : end;
      // はじめの台詞：前から鳴っている声（ボスの前のひとこと など）が済むのを、少し待つ。声の無い台詞なら、待たずに出して、前の声も切らない
      const first = i < 0, sent = ready && go;
      const lead = first && !sent && !!cues[0]?.voice && (wait += dt) < BEFORE && audio.voiceLeft?.() > 0;
      if (sent) t = next;
      else {
        t = lead || (!first && sp.busy) ? Math.min(t + dt, Math.max(t, next - 1e-3)) : t + dt;
      }
      if (t >= end) return finish();
      while (!lead && i + 1 < cues.length && t >= cues[i + 1].at) {
        i += 1;
        if ((i + 1 >= cues.length || t < cues[i + 1].at) && (cues[i].voice || !first || sent)) sp.say(cues[i].voice);
      }
      sp.tick(dt);
      return true;
    },
    stop: finish,
    pause(v) { if (on) sp.pause(v); },
    get t() { return t; },
    get i() { return i; },
    get n() { return cues.length; },
    get ready() { return quiet >= QUIET; },
    get busy() { return on; },
  };
}

// 遊んでいる画面（play.js）で出る掛け合いの、押し方。決定（跳ぶ・攻撃のキー）とタップで次へ、右下の「とばす」で まるごと飛ばす。
// act は、対バンの MV（台詞でない長い演出）を飛ばす操作（前からある、攻撃・タップ）
export const TALK_HINT = COARSE ? 'タップで つぎへ' : 'クリック・攻撃で つぎへ';
export function readPress(app) {
  const { input, pointer: p } = app, tap = !!p.clicked, off = tap && inside(p, skipBox());
  const act = tap || input.confirm || input.pressed('attack');
  return { act, off, pointer: p, go: !off && (act || input.pressed('jump')), held: p.down || input.down('attack') || input.down('jump') };
}
