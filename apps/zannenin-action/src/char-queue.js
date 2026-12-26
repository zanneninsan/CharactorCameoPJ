// キャラクターを選ぶ画面の、絵を読む順番（2026-12-26、0.20.2）。
// 前は、画面を開いたときに全員の絵（そのときの8体で、約72MB）を一度に頼んでいたので、回線を分け合い、だれの絵も、ほとんど全部が届くまでそろわなかった。
//   - カーソルの合っているキャラを、先に読む。残りは、並び順に1体ずつ読む（1体の中の絵は、並べて読む）
//   - カーソルが HOLD 秒とどまったら、そのキャラは順番を待たずに読みはじめる（通りすぎただけのキャラは、割りこませない）
// 読みおわるまで続けるので、最後にそろう絵は前と同じ。
const HOLD = 0.15;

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
    // 毎コマ呼ぶ。c：カーソルの合っているキャラ（いなければ null）
    look(c, dt) {
      if (c !== on) { on = c; held = 0; return; }
      held += dt;
      if (c && held >= HOLD && rest.includes(c)) run(c);
    },
    get left() { return rest.length; },
  };
}
