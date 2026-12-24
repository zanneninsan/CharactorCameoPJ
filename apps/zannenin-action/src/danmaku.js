// 弾幕コメント。見ている人たちの声が、画面を右から左へ流れる（動画サイト風）。
// 遊びの出来事（連撃、必殺技、被弾、ボス、クリアなど）に合わせて流す。文言はすべて仮。
import { BODY } from './fonts.js';

const KEY = 'zanact.danmaku';
export const danmakuOpt = {
  get on() { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } },
  set on(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 保存できなくても動かす */ } },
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
const PENDING_MAX = 14; // 段が空くのを待つコメントの上限（あふれた分は流さない）

// own: キャラごとの差し替え（種類 → 文言の並び）。書いてある種類だけ、上の表の代わりに使う。
export function createDanmaku(W, own = null) {
  const flows = [];    // 流れているコメント
  const fixed = [];    // 上に固定で出るコメント
  const pending = [];  // これから出すコメント
  const recent = [];
  const laneFree = new Array(LANES).fill(0); // その段の末尾が空く時刻
  let time = 0, idleT = 2.5;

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
      if (!danmakuOpt.on) return;
      fixed.push({ text, t: 0, life: 2.6, color, row: fixed.length % 2 });
    },
    // mood：何も起きていない間に流すコメントの種類。null なら、何も起きていない間は流さない（呼び出し側が say で流す）
    update(dt, mood = 'idle') {
      time += dt;
      if (!danmakuOpt.on) { flows.length = 0; fixed.length = 0; pending.length = 0; return; }
      idleT -= dt;
      if (idleT <= 0) { idleT = 2.2 + Math.random() * 3.2; if (mood) pending.push({ at: time, type: mood }); }
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        if (pending[i].at > time) continue;
        if (!pending[i].text) pending[i].text = pick(pending[i].type);
        if (spawn(pending[i].text)) pending.splice(i, 1);
        else pending[i].at = time + 0.2 + Math.random() * 0.3; // 段が空くまで待つ
      }
      if (pending.length > PENDING_MAX) pending.splice(0, pending.length - PENDING_MAX);
      for (const c of flows) c.x -= c.speed * dt;
      for (let i = flows.length - 1; i >= 0; i -= 1) if (flows[i].x < -flows[i].estW - 80) flows.splice(i, 1);
      for (const c of fixed) c.t += dt;
      for (let i = fixed.length - 1; i >= 0; i -= 1) if (fixed[i].t > fixed[i].life) fixed.splice(i, 1);
      if (flows.length > 60) flows.splice(0, flows.length - 60);
    },
    draw(g) {
      if (!danmakuOpt.on || (!flows.length && !fixed.length)) return;
      g.save();
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.globalAlpha = 0.9;
      for (const c of flows) {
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
}
