// キャラクターを選ぶ画面の、絵を読む順番（2026-12-26、0.20.2。2026-12-27 に、見るための絵と、遊ぶための絵に分けた）。
// 前は、画面を開くと全員の「遊ぶための絵」（一式と声。約39MB）まで読んでいて、すぐ閉じても最後まで続いた。いまの決まり：
//   - 全員ぶんを読むのは、見るための絵（待機の絵。player-look.js の loadLook）だけ。カーソルの合っているキャラが先で、残りは並び順に1体ずつ
//   - カーソルが HOLD 秒とどまったら、そのキャラは順番を待たずに読みはじめる（通りすぎただけのキャラは、割りこませない）
//   - 遊ぶための絵は、決めたキャラの分だけ（scenes/chars.js の decide）。AHEAD 秒とどまったキャラは、決める前から少しずつ読んでおく（createAhead）
//   - 画面を離れたら、まだ始めていない分は、どちらも捨てる（stop）
const HOLD = 0.15, AHEAD = 0.8, SIDE = 2; // AHEAD と SIDE（先読みで、一度に読む数）は仮

// load(c)：そのキャラの絵を読む約束（Promise）を返す。1回の順番の中では、同じキャラに2度は呼ばない
export function createCharQueue(load) {
  let rest = [], turn = 0, on = null, held = 0;
  const run = (c) => {
    rest = rest.filter((x) => x !== c);
    return Promise.resolve(load(c)).catch(() => {}); // 1体が読めなくても、次へ進む
  };
  return {
    // 読みはじめる。first：先に読むキャラ
    async start(list, first) {
      const mine = turn += 1;
      rest = [...list]; on = first; held = HOLD;
      let c = rest.includes(first) ? first : rest[0];
      while (c && mine === turn) { await run(c); c = rest[0]; }
    },
    // まだ読みはじめていない分を捨てる（読みはじめた物は、そのまま終わるまで読む）
    stop() { turn += 1; rest = []; },
    // 毎コマ呼ぶ。c：カーソルの合っているキャラ（いなければ null）
    look(c, dt) {
      if (c !== on) { on = c; held = 0; return; }
      held += dt;
      if (c && held >= HOLD && rest.includes(c)) run(c);
    },
    get left() { return rest.length; },
  };
}

// 決める前の先読み。同じキャラ・同じ色に AHEAD 秒とどまったら、遊ぶための絵を SIDE 個ずつ読む。ほかへ移ったら、まだ始めていない分は捨てる
export function createAhead() {
  let on = '', held = 0, list = [], busy = 0;
  const pump = () => {
    while (busy < SIDE && list.length) {
      busy += 1;
      Promise.resolve().then(list.shift()).catch(() => {}).then(() => { busy -= 1; pump(); });
    }
  };
  return {
    // 毎コマ呼ぶ。key：見ているキャラと色の名前（いなければ ''）、jobs()：読む手順の並びを返す
    look(key, dt, jobs) {
      if (key !== on) { on = key; held = 0; list = []; return; }
      if (!key || held >= AHEAD) return;
      held += dt;
      if (held >= AHEAD) { list = [...jobs()]; pump(); }
    },
    stop() { on = ''; held = 0; list = []; },
    get left() { return list.length; },
  };
}
