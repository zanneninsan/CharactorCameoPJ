// 弾幕コメント。見ている人たちの声が、画面に出る。出し方は2つ（設定とポーズの「コメント」で選ぶ）：
//   弾幕   …… 画面を右から左へ流れる（動画サイト風）
//   配信風 …… 画面の左に、コメント欄が出る（生配信のチャット風。新しいコメントが下に足され、古いものは上へ送られる。
//              2026-12-25 ユーザー指定：「弾幕コメントのバリエーションに、配信風を加えて。画面の一部にコメント欄があるスタイル」）
// 遊びの出来事（連撃、必殺技、被弾、ボス、クリアなど）に合わせて出す。文言・名前はすべて仮。
import { BODY } from './fonts.js';

const KEY = 'zanact.danmaku';
// 記録：'0'＝なし、'2'＝配信風、ほか（'1'・未設定）＝弾幕。前の版の あり／なし は、そのまま 弾幕／なし になる。
const MODES = [{ id: 'flow', name: '弾幕', v: '1' }, { id: 'chat', name: '配信風', v: '2' }, { id: 'off', name: 'なし', v: '0' }];
export const danmakuOpt = {
  get mode() { try { const v = localStorage.getItem(KEY); return v === '0' ? 'off' : v === '2' ? 'chat' : 'flow'; } catch { return 'flow'; } },
  set mode(id) { const m = MODES.find((x) => x.id === id) || MODES[0]; try { localStorage.setItem(KEY, m.v); } catch { /* 保存できなくても動かす */ } },
  get on() { return this.mode !== 'off'; },
  // 設定の行に出す字（「コメント：弾幕」）と、押したときの切り替え（弾幕 → 配信風 → なし → 弾幕）
  get label() { return `コメント：${MODES.find((x) => x.id === this.mode).name}`; },
  next() { const i = MODES.findIndex((x) => x.id === this.mode); this.mode = MODES[(i + 1) % MODES.length].id; return this.mode; },
};

const LINES = {
  start: ['わこつ', 'きたああ', '待ってた', '教祖さま〜！', '初見です', 'はじまった', 'こんばんは', '今日も尊い', 'ｗｋｔｋ', '正座待機'],
  idle: ['かわいい', 'ツインテ揺れてる', 'おでこ', '尊い', 'ｗ', '満足', '歩き方すき', 'BGMいいな', 'のんびりいこう', 'ここ好き', '銀髪たすかる', 'たらこ食べたい', 'ラーメンどこ', '今北', 'ぬるぬるしてきた', '背景きれい', '教祖服いいよね'],
  combo: ['うおおおお', 'つよい', 'すご', 'はっや', '8888', 'コンボえぐい', 'きもちいい', 'ないすぅ', 'これはうまい', 'ｗｗｗｗ', '爽快'],
  combobig: ['88888888888', '神', '止まらねえ', 'やばすぎ', '教祖さまつよすぎ', '入信します', 'ｗｗｗｗｗｗｗｗ', 'まだ続くの！？'],
  special: ['きたあああ', '満足波！', '出た', 'かっこいい', 'ｷﾀ━━━━', 'まぶしい', '浄化される', 'ありがたや'],
  pillar: ['昇天', '十字きた', '打ち上げたｗ', '天に召されろ', 'きれい', 'ありがたや'],
  tea: ['お茶たすかる', 'ティータイム', '優雅', 'ずずー', '余裕で草', 'いま飲むの？ｗ'],
  ultimate: ['大満足', 'うおおおおおおお', '画面まっしろ', '全部消えたｗ', '888888888888', 'これが奥義', '満足した', 'ありがとうございます', '大満足！！！'],
  hurt: ['あっ', 'いたい', 'あぶない', 'どんまい', 'ぬるっ', '大丈夫？', 'ああ〜'],
  low: ['回復して', 'お茶のんで', 'やばい', 'にげて', 'がんばれ', 'ラーメンさがして'],
  dead: ['ああああ', 'どんまい', 'おつ…', 'もう一回', 'ざんねん…', 'ｗｗｗ', 'まだいける'],
  boss: ['でっか', 'ボスきた', 'ぬるぬるで草', 'つよそう', 'たこ焼きにしよう', '王冠かわいい', 'がんばれ教祖さま', '曲かわった'],
  boss2: ['でっか', 'ボスきた', '浮いてる', 'つよそう', 'イカ焼きにしよう', '弾幕きた', 'がんばれ教祖さま', '曲かわった', 'よけて！'],
  bosskill2: ['滅', 'うおおおおおお', '8888888888', 'たおした！', 'イカ焼き確定', 'つよすぎ', 'GG', '神回', '全クリおめ'],
  boss3: ['でっか', 'ボスきた', 'カニだ', 'はさみでかすぎ', 'つよそう', 'カニ鍋にしよう', '王冠かわいい', 'がんばれ', '曲かわった', '横歩きはやい'],
  bosskill3: ['うおおおおおお', '8888888888', 'たおした！', 'カニ鍋確定', 'つよすぎ', 'GG', '神回', '全クリおめ', 'ひっくり返ったｗ'],
  boss4: ['でっか', 'ボスきた', 'アンコウだ', '口でかすぎ', '提灯きれい', 'あん肝', '王冠かわいい', 'がんばれ', '曲かわった', '暗いのこわい'],
  bosskill4: ['うおおおおおお', '8888888888', 'たおした！', 'あんこう鍋確定', 'つよすぎ', 'GG', '神回', '全クリおめ', '明るくなった'],
  // スペシャルステージ（ゲストとの対決）。awake5：相手が覚醒したとき・大技をためはじめたとき
  boss5: ['エリセだ！', 'エリセちゃーん', 'ゲストきた', '対バンだ', 'かわいい', '歌うますぎ', 'つよそう', 'がんばれー', '曲かわった', 'どっちも がんばれ', 'ペンライト用意'],
  awake5: ['覚醒きた', '本気だ', '光ってる', 'ここからが本番', 'やばい', 'はやい！', 'アンコール！', 'うおおおお', '止めて！'],
  bosskill5: ['勝った！', '8888888888', 'いい勝負だった', 'ナイスファイト', 'GG', '神回', 'アンコール！', 'どっちも すごい', 'また見たい'],
  // 2つ目のスペシャルステージ（夜桜はなび）
  boss6: ['はなびちゃんだ！', 'ゲストきた', '対戦よろしく', 'かわいい', 'カードつよそう', 'つよそう', 'がんばれー', '曲かわった', 'どっちも がんばれ', 'たーまやー'],
  awake6: ['覚醒きた', '本気だ', '光ってる', 'ここからが本番', 'やばい', 'カードふえた', '花火ふえた', 'うおおおお', '止めて！'],
  bosskill6: ['勝った！', '8888888888', 'いい試合だった', '対あり', 'GG', '神回', 'ナイスゲーム', 'どっちも すごい', 'また見たい'],
  // 第一章のラスボス（うーぱ）
  boss7: ['ラスボスきた', 'うーぱ！？', 'ウーパールーパーだ', 'かわいい', '毒舌だ', 'えら ぴこぴこ', 'つよそう', '曲かわった', 'がんばれ', 'しっぽ太い', '語尾うぱ'],
  awake7: ['本気だ', 'おこった', '波くるぞ', 'ここからが本番', 'やばい', 'はやい！', 'うぱああああ', '止めて！', '再生ずるいｗ'],
  bosskill7: ['勝った！', '8888888888', '第一章 完！', 'うおおおおおお', 'いい勝負だった', '仲直りして', 'GG', '神回', 'おつうぱ'],
  bosskill: ['滅', 'うおおおおおお', '8888888888', 'たおした！', 'たこ焼き確定', 'つよすぎ', 'GG', '神回'],
  clear: ['満足。', '満足', '8888888888', 'おつ', '乙', 'クリアおめ', 'いい満足だった', 'つぎも見る', '88888'],
  levelup: ['レベルアップおめ', 'つよくなった', 'おめ', '成長してる'],
  chest: ['宝箱！', 'なにが出るかな', '金貨じゃらじゃら'],
  ramen: ['ラーメン！', 'うまそう', '飯テロ'],
  kill: ['ないす', 'ぬるっ', 'たおした', '浄化', 'ばいばい', '成仏'],
  tarako: ['たらこ！？', 'たらこ撃つなｗ', 'もったいない', 'たらこ弾は草'],
};
const COLORS = ['#ffe14a', '#ff8fc8', '#8fe8ff', '#9dffb0', '#ffb070'];
// 流す段は画面の上のほうだけ（体力表示の下〜自機の頭の上あたり）。自機や敵の上は横切らせない。
const LANE_TOP = 122, LANE_H = 38, LANES = 5, FLOW_SEC = 5.2;
// 配信風のコメント欄。置き場所は画面の左、体力の表示の下（右下はタッチのボタン、まん中の下はボスの体力、右上は連撃の数が使う）。
// 上の端と行の数は、遊びの画面が draw に渡せる（チュートリアルは、左上に札が出るので、下げて1行減らす）。
// 既定の 124〜372 は、上が体力の表示、下が自機の頭とタッチの移動スティック（410 から）に掛からない範囲。
const CHAT = { x: 16, y: 124, w: 318, head: 30, row: 30, rows: 7, keep: 24 };
// コメントを書いた人の名前（仮。色は名前ごとに決まる）
const NAMES = ['満足民', 'たらこ班', '銀髪推し', 'おでこ派', '初見さん', 'ラーメン部', 'ぬるぬる係', '通りすがり', '夜ふかし勢', 'お茶くみ', 'ツインテ委員', '下北の民'];
const NAME_COLORS = ['#ffe14a', '#ff8fc8', '#8fe8ff', '#9dffb0', '#ffb070', '#c9b4ff'];
const PENDING_MAX = 14; // 段が空くのを待つコメントの上限（あふれた分は流さない）

// own: キャラごとの差し替え（種類 → 文言の並び）。書いてある種類だけ、上の表の代わりに使う。
export function createDanmaku(W, own = null) {
  const flows = [];    // 流れているコメント
  const fixed = [];    // 上に固定で出るコメント
  const pending = [];  // これから出すコメント
  const recent = [];
  const laneFree = new Array(LANES).fill(0); // その段の末尾が空く時刻
  const chat = [];     // 配信風：コメント欄の行（古い順）{ name, color, text, hi, born }
  let time = 0, idleT = 2.5, chatSlide = 0, chatAlpha = 1; // chatSlide：新しい行が入った直後の、下からせり上がる量（0〜1）

  function pick(type) {
    const list = (own && own[type]) || LINES[type] || LINES.idle;
    for (let i = 0; i < 6; i += 1) {
      const s = list[Math.floor(Math.random() * list.length)];
      if (!recent.includes(s)) { recent.push(s); if (recent.length > 7) recent.shift(); return s; }
    }
    return list[Math.floor(Math.random() * list.length)];
  }
  function spawn(text, opt = {}) {
    const big = opt.big ?? Math.random() < 0.14;
    const size = opt.size || (big ? 40 : 28 + Math.floor(Math.random() * 3) * 2);
    const estW = text.length * size * 0.95;
    const speed = (W + estW) / FLOW_SEC;
    // 末尾が空いている段から選ぶ。どの段も空いていなければ流さず、呼び出し側が少し待って出し直す
    // （同じ段に重ねて流すと、字どうしが重なって読めない）。
    const free = [...Array(LANES).keys()].filter((i) => laneFree[i] <= time);
    if (!free.length) return false;
    const lane = free[Math.floor(Math.random() * free.length)];
    laneFree[lane] = time + (estW + 60) / speed;
    flows.push({ text, x: W + 10, y: LANE_TOP + lane * LANE_H + (big ? 4 : 0), size, speed, estW, color: opt.color || (Math.random() < 0.16 ? COLORS[Math.floor(Math.random() * COLORS.length)] : '#ffffff') });
    return true;
  }

  // 配信風：コメント欄へ1行足す。hi（色）を渡すと、目立つ行になる（弾幕の、上に固定で出る大きなコメントに当たる）
  function post(text, hi = null) {
    const i = Math.floor(Math.random() * NAMES.length);
    chat.push({ name: NAMES[i], color: NAME_COLORS[i % NAME_COLORS.length], text, hi, born: time });
    if (chat.length > CHAT.keep) chat.splice(0, chat.length - CHAT.keep);
    chatSlide = 1;
  }

  return {
    // 出来事に合わせてコメントを流す。n は人数ぶん（少しずつ遅れて出る）
    emit(type, n = 3, spread = 1.4) {
      if (!danmakuOpt.on) return;
      for (let i = 0; i < n; i += 1) pending.push({ at: time + 0.15 + Math.random() * spread, type });
    },
    // 文言をじかに渡して流す（texts の中から、人数ぶん選ぶ）。チュートリアルのように、その場面だけの文言を持つ所が使う。
    say(texts, n = 1, spread = 1.4) {
      if (!danmakuOpt.on || !texts || !texts.length) return;
      for (let i = 0; i < n; i += 1) {
        let text = texts[Math.floor(Math.random() * texts.length)];
        for (let k = 0; k < 5 && recent.includes(text); k += 1) text = texts[Math.floor(Math.random() * texts.length)];
        recent.push(text); if (recent.length > 7) recent.shift();
        pending.push({ at: time + 0.15 + Math.random() * spread, type: 'idle', text });
      }
    },
    // 画面の上に固定で出す大きなコメント
    shout(text, color = '#ff5a5a') {
      const mode = danmakuOpt.mode;
      if (mode === 'off') return;
      if (mode === 'chat') post(text, color); else fixed.push({ text, t: 0, life: 2.6, color, row: fixed.length % 2 });
    },
    // mood：何も起きていない間に流すコメントの種類。null なら、何も起きていない間は流さない（呼び出し側が say で流す）
    update(dt, mood = 'idle') {
      time += dt;
      const mode = danmakuOpt.mode;
      if (mode === 'off') { flows.length = 0; fixed.length = 0; pending.length = 0; chat.length = 0; return; }
      // 出し方を途中で替えたとき（ポーズのメニュー）：前の出し方の物は消す
      if (mode === 'chat') { flows.length = 0; fixed.length = 0; } else chat.length = 0;
      chatSlide = Math.max(0, chatSlide - dt / 0.16);
      idleT -= dt;
      if (idleT <= 0) { idleT = 2.2 + Math.random() * 3.2; if (mood) pending.push({ at: time, type: mood }); }
      if (mode === 'chat') {
        // 配信風：時刻が来た順に、1行ずつ足す（まとめて来ても、前の行がせり上がり終わってから次を出す）
        let due = -1;
        for (let i = 0; i < pending.length; i += 1) if (pending[i].at <= time && (due < 0 || pending[i].at < pending[due].at)) due = i;
        if (due >= 0 && chatSlide <= 0) { const c = pending.splice(due, 1)[0]; post(c.text || pick(c.type)); }
      } else {
        for (let i = pending.length - 1; i >= 0; i -= 1) {
          if (pending[i].at > time) continue;
          if (!pending[i].text) pending[i].text = pick(pending[i].type);
          if (spawn(pending[i].text)) pending.splice(i, 1);
          else pending[i].at = time + 0.2 + Math.random() * 0.3; // 段が空くまで待つ
        }
      }
      if (pending.length > PENDING_MAX) pending.splice(0, pending.length - PENDING_MAX);
      for (const c of flows) c.x -= c.speed * dt;
      for (let i = flows.length - 1; i >= 0; i -= 1) if (flows[i].x < -flows[i].estW - 80) flows.splice(i, 1);
      for (const c of fixed) c.t += dt;
      for (let i = fixed.length - 1; i >= 0; i -= 1) if (fixed[i].t > fixed[i].life) fixed.splice(i, 1);
      if (flows.length > 60) flows.splice(0, flows.length - 60);
    },
    // 配信風のコメント欄が画面のどこにあるか（画面の座標）。配信風でなければ null。重なる物があるかを、呼ぶ側が見るのに使う
    chatBox(opt = null) {
      if (danmakuOpt.mode !== 'chat') return null;
      const rows = (opt && opt.rows) || CHAT.rows;
      return { x: CHAT.x, y: (opt && opt.top) || CHAT.y, w: CHAT.w, h: CHAT.head + rows * CHAT.row + 8 };
    },
    // opt：配信風のコメント欄の置き方 { top, rows, dim }（書かなければ CHAT の値。dim＝薄くする：手前に読ませたい物が重なる間）
    draw(g, opt = null) {
      const mode = danmakuOpt.mode;
      if (mode === 'chat') {
        // 薄くする・戻すは、ぱっと切り替えず、0.15 秒ほどでなじませる
        const to = opt && opt.dim ? 0.22 : 1;
        chatAlpha += Math.max(-0.11, Math.min(0.11, to - chatAlpha));
        drawChat(g, (opt && opt.top) || CHAT.y, (opt && opt.rows) || CHAT.rows);
        return;
      }
      if (mode === 'off' || (!flows.length && !fixed.length)) return;
      g.save();
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.globalAlpha = 0.9;
      for (const c of flows) {
        if (opt && opt.flow) { opt.flow(g, c); continue; } // ドパモードでは、描くのも src/dopa.js が引き受ける
        g.font = `900 ${c.size}px ${BODY}`;
        g.lineWidth = Math.max(4, c.size * 0.16); g.strokeStyle = 'rgba(0,0,0,0.82)'; g.strokeText(c.text, c.x, c.y);
        g.fillStyle = c.color; g.fillText(c.text, c.x, c.y);
      }
      g.textAlign = 'center';
      for (const c of fixed) {
        g.globalAlpha = Math.min(1, c.t / 0.08, (c.life - c.t) / 0.3) * 0.95;
        g.font = `900 46px ${BODY}`;
        g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(c.text, W / 2, 132 + c.row * 54);
        g.fillStyle = c.color; g.fillText(c.text, W / 2, 132 + c.row * 54);
      }
      g.restore();
    },
  };

  // 配信風のコメント欄：うすい板の上に、見出し（LIVE の印と「コメント」）と、下が新しい順に並ぶ行。
  function drawChat(g, top, rows) {
    const c = CHAT, h = c.head + rows * c.row + 8;
    g.save();
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
    g.globalAlpha = chatAlpha;
    g.fillStyle = 'rgba(12,10,14,0.42)'; g.beginPath(); g.roundRect(c.x, top, c.w, h, 8); g.fill();
    g.strokeStyle = 'rgba(212,167,44,0.55)'; g.lineWidth = 1.5; g.stroke();
    // 見出し
    const hy = top + c.head / 2 + 2;
    g.fillStyle = `rgba(255,90,90,${(0.7 + 0.3 * Math.sin(time * 4)).toFixed(2)})`; g.beginPath(); g.arc(c.x + 18, hy, 5, 0, Math.PI * 2); g.fill();
    g.font = `900 15px ${BODY}`; g.fillStyle = '#ff8a8a'; g.fillText('LIVE', c.x + 30, hy);
    g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.85)'; g.fillText('コメント', c.x + 76, hy);
    g.fillStyle = 'rgba(212,167,44,0.4)'; g.fillRect(c.x + 10, top + c.head, c.w - 20, 1);
    // 行（下が新しい）。板の外へ出る分は切る
    g.beginPath(); g.rect(c.x, top + c.head + 2, c.w, rows * c.row + 4); g.clip();
    const bottom = top + c.head + 4 + rows * c.row;
    const shown = chat.slice(-(rows + 1));
    for (let i = 0; i < shown.length; i += 1) {
      const e = shown[shown.length - 1 - i];
      const y = bottom - (i + 0.5) * c.row + chatSlide * c.row;
      const a = Math.min(1, (time - e.born) / 0.12 + 0.2) * (i >= rows - 1 ? 0.55 : 1);
      let x = c.x + 12;
      if (e.hi) {
        g.fillStyle = e.hi;
        g.globalAlpha = a * 0.28 * chatAlpha; g.fillRect(c.x + 4, y - c.row / 2 + 2, c.w - 8, c.row - 4);
        g.globalAlpha = a * chatAlpha; g.fillRect(c.x + 4, y - c.row / 2 + 2, 4, c.row - 4);
        x += 4;
      }
      g.globalAlpha = a * chatAlpha;
      g.font = `700 14px ${BODY}`;
      const nw = Math.min(96, g.measureText(e.name).width);
      g.fillStyle = e.color; g.fillText(e.name, x, y + 1, 96);
      x += nw + 10;
      g.font = `${e.hi ? 900 : 700} 20px ${BODY}`;
      const room = c.x + c.w - 10 - x;
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(e.text, x, y, room);
      g.fillStyle = e.hi ? '#ffffff' : '#fff8e6'; g.fillText(e.text, x, y, room);
    }
    g.restore();
  }
}
