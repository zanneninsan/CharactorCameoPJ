// ステージの検査（src/stage-check.js）が見つけた道を、本物のゲームで通す自動操作。ゲーム本体からは読み込まない。
// 使う所：tools/stage-play.mjs（画面なし）と、ブラウザのコンソール（await import('/tools/stage-bot.js')）。
// やり方：いまの場所と、色・門・鍵の状態から「つぎの1手」を引き、キーを押す。ずれたら、着いた所からまた引き直す。
// 検査と本物の動きが食いちがうと、通れずに止まる（それを見つけるための道具でもある）。
import { createReach, BODY } from '../src/stage-check.js';
import { moverAt, BEAT, COLOR_KEYS } from '../src/stage-parts.js';

const T = 64;
const SPIN = (o, u) => { if (o.mode === 'ride') return Math.min(1, u); if (o.mode === 'swing') { const c = (u * 2) % 2; return c <= 1 ? c : 2 - c; } return u % 1; };

// 見つけた道から「ここからゴールまで、あと何コマ」の表を作る。opt.endOk(l)：ゴールに着いてよい、手前の場所を選ぶ（seal-play.mjs）
export function planStage(level, opt = {}) {
  const r = createReach(level, { ...opt, trace: true });
  while (!r.step(1000));
  const L = r.labels; if (opt.endOk) for (const l of L) if (l.ends && !opt.endOk(l)) l.ends = [];
  const back = L.map(() => []), left = new Float64Array(L.length).fill(Infinity), q = [];
  for (const l of L) { for (const o of l.out || []) back[o.to].push([l.i, o.f + (o.edge.act === 'fly' ? 6 : 0)]); for (const e of l.ends || []) if (e.f < left[l.i]) left[l.i] = e.f; if (left[l.i] < Infinity) q.push(l.i); }
  // 近い順に広げる（数が多くないので、段ごとの入れ物で足りる）
  const bucket = new Map(), put = (i) => { const k = Math.floor(left[i] / 8); if (!bucket.has(k)) bucket.set(k, []); bucket.get(k).push(i); };
  q.forEach(put);
  for (let k = 0, miss = 0; miss < 400; k += 1) {
    const b = bucket.get(k);
    if (!b) { miss += 1; continue; }
    miss = 0;
    for (let n = 0; n < b.length; n += 1) { const i = b[n]; if (Math.floor(left[i] / 8) !== k) continue; for (const [j, f] of back[i]) if (left[i] + f < left[j] - 0.01) { left[j] = left[i] + f; put(j); } }
    bucket.delete(k);
  }
  const at = new Map();
  for (const l of L) { if (!at.has(l.node.key)) at.set(l.node.key, []); at.get(l.node.key).push(l); }
  return { r, left, at, ok: !!r.goal, wide: level.w };
}

// w()：いまのプレイの世界。keys：{ down(code), up(code) }。plan：planStage の結果
export function createStageBot(plan, w, keys, { log = null, used = new WeakMap() } = {}) {
  const { r, left, at } = plan, held = new Set();
  const set = (k, v) => { if (v && !held.has(k)) { keys.down(k); held.add(k); } else if (!v && held.has(k)) { keys.up(k); held.delete(k); } };
  const ax = (d) => { set('ArrowRight', d > 0); set('ArrowLeft', d < 0); };
  const free = () => { for (const k of [...held]) set(k, false); };
  const P = () => w().player;
  const note = (s) => { if (log) log(`${((w().time || 0)).toFixed(1)}秒 (${(P().x / T).toFixed(2)},${(P().y / T).toFixed(2)}) ${s}`); };
  let lifts = null;
  const liftOf = (m) => { if (!lifts) { const got = new Set(); lifts = r.movers.map((q) => { const hit = w().lifts.find((l) => !got.has(l) && (l.part ? l.part.x0 === q.o.x0 && l.part.y0 === q.o.y0 && l.part.mode === q.o.mode && l.part.dx === q.o.dx : Math.abs(l.x0 - q.o.x0) < 1 && Math.abs(l.y0 - q.o.y0) < 1 && Math.abs(l.mx - q.o.dx * T) < 1)); got.add(hit); return hit; }); } return lifts[m]; }; // 同じ形の床が2つあっても、別々に対応させる

  function state() {
    const g = w().gim ? w().gim.peek() : null, s = { P: 0, t: [0, 0, 0, 0, 0, 0], gate: w().gateWant ? 1 : 0, kg: 0, dr: 0, b: 0, r: 0 };
    if (g) {
      s.b = Math.floor(g.beatT / BEAT) % 2; s.r = Math.round((BEAT - (g.beatT % BEAT)) * 60);
      COLOR_KEYS.forEach((c, i) => { s.t[i] = Math.max(0, Math.round(g.back[c] * 60)); s.t[3 + i] = Math.max(0, Math.round(g.held[c] * 60)); if (g.tog[c] !== s.t[i] > 0) s.P |= 1 << i; });
      g.got.slice(0, 26).forEach((v, i) => { if (v) s.kg |= 1 << i; });
      for (const [cell, id] of r.doors.id) if (w().level.tiles[Math.floor(cell / plan.wide)][cell % plan.wide] !== 'K') // 扉のマスの番号は、道を引いた面の幅で読む（右を切り落とした面で引くことがある。tools/seal-play.mjs）
        s.dr |= 1 << id;
    }
    return s;
  }
  const sig = (s) => `${s.P}|${s.gate}|${s.kg}|${s.dr}|${s.t.map((v) => (v > 0 ? 1 : 0)).join('')}`;
  // その場所の候補のうち、いまの状態に合う物
  function match(key, s) {
    let best = null, bs = Infinity;
    for (const l of at.get(key) || []) {
      if (left[l.i] === Infinity || l.s.P !== s.P || l.s.gate !== s.gate || l.s.kg !== s.kg || l.s.dr !== s.dr) continue;
      let c = 0;
      l.s.t.forEach((v, i) => { if (v > 0 !== s.t[i] > 0) c += 400; if (v > s.t[i] + 4) c += (v - s.t[i]) * 3; else c += (s.t[i] - v) * 0.2; });
      if (l.s.b !== s.b) c += 150; else if (s.r) c += l.s.r > s.r + 4 ? 40 + (l.s.r - s.r) * 0.3 : (s.r - l.s.r) * 0.1; // 時間の床の、いま有る側と、入れかわるまでの長さ
      if (c < bs) { bs = c; best = l; }
    }
    return bs < 400 ? best : null;
  }
  const nearK = (m) => { const L = liftOf(m), a = r.movers[m].at; let k = 0, d = Infinity; a.forEach(([x, y], i) => { const e = Math.hypot(x - L.x, y - L.y); if (e < d) { d = e; k = i; } }); return [k, d]; };
  function here(s) {
    const p = P();
    if (p.ride) { const m = r.movers.findIndex((_, i) => liftOf(i) === p.ride); const [k] = nearK(m), n = r.movers[m].at.length; for (const d of [0, 1, -1, 2, -2]) { const l = match(`m${m},${r.movers[m].loop ? (k + d + n) % n : k + d}`, s); if (l) return l; } return null; }
    if (p.onGround) {
      let best = null, bd = Infinity;
      for (const gi of r.near(p.x)) for (let dy = -10; dy <= 10; dy += 1) {
        const l = match(`s${gi},${Math.round(p.y) + dy}`, s);
        if (l) { const d = Math.abs(l.node.x - p.x) + Math.abs(dy) * 0.5 + left[l.i] * 0.02; if (d < bd) { bd = d; best = l; } }
      }
      return best;
    }
    if (p.vy < -1000) { const q = r.springs.find((v) => Math.abs(v.x - p.x) < 60 && Math.abs(v.y - p.y) < 90); if (q) { // 踏んだ高さは、いまの上向きの勢いから逆算する
      const m = (p.vy + 1420) / 45, y0 = p.y + (m * (1420 - 22.5 * (m + 1))) / 60; let b = null, bc = Infinity;
      for (const key of at.keys()) { if (!key.startsWith(`p${q.e.x},${q.e.y},`)) continue; const l = match(key, s); if (!l) continue; const c = Math.abs(l.node.x - p.x) * 2 + Math.abs(l.node.y - y0); if (c < bc) { bc = c; b = l; } }
      if (b) return b;
    } }
    let best = null, bd = 60;
    r.winds.forEach((q, i) => {
      if (q.dir !== 'up' || !(p.x > q.x && p.x < q.x + q.w && p.y > q.y - 24 && p.y - p.h * 0.5 < q.y + q.h)) return;
      for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) { const l = match(`a${i},${Math.round(p.x / 32) + dx},${Math.round(p.y / 32) + dy}`, s); if (l) { const d = Math.hypot(l.node.x - p.x, l.node.y - p.y); if (d < bd) { bd = d; best = l; } } }
    });
    return best;
  }
  // いちど使った跳び方は、次から少し後回しにする（体の力がちがうキャラで、同じ失敗をくり返さないように）
  const again = (e) => (used.get(e) || 0) * 45;
  // 歩いて行く先が、ゴールへ近づかないなら選ばない（同じ近さの2点の間を、行ったり来たりし続けるため）
  const bestOf = (l) => { if (!l) return null; let b = null, bc = Infinity; for (const e of l.ends || []) if (e.f + again(e) < bc) { bc = e.f + again(e); b = { edge: e, to: -1, f: e.f }; } for (const o of l.out || []) { if (o.edge.act === 'walk' && left[o.to] >= left[l.i]) continue; const c = left[o.to] + o.f + (o.edge.act === 'fly' ? 6 : 0) + again(o.edge); if (c < bc) { bc = c; b = o; } } return b; };

  // ---- 間（ま）合わせ ----
  function liftIn(m, f) { // f コマあとの、動く床の位置
    const L = liftOf(m);
    if (L.part) { const o = L.part; if (!w().gim.linked(o.link) || o.mode === 'ride') return [L.x, L.y]; return moverAt(o, SPIN(o, L.u + f / 60 / (o.mode === 'swing' ? o.sec * 2 : o.sec))); }
    const k = 0.5 - 0.5 * Math.cos((((L.t || 0) + f / 60) / L.period) * Math.PI * 2);
    return [L.x0 + L.mx * k, L.y0 + L.my * k];
  }
  const cell = (x, y) => { const lv = w().level, tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h ? '.' : lv.tiles[ty][tx]; };
  const beatUp = (ch, f) => { const b = w().gim.peek().beatT + f / 60; return (Math.floor(b / BEAT) % 2 === 0) === (ch === 't') ? BEAT - (b % BEAT) : 0; };
  function timed(e, path, to = -1) { // いま始めて、うまく着けるか。to：着いたときの、予定の状態の番号
    if (e.to && e.to.kind === 'm') { const [x, y] = liftIn(e.to.m, e.f), [gx, gy] = r.movers[e.to.m].at[e.to.k]; const off = Math.abs(gx + (e.x || 0) - x); if (Math.abs(x - gx) > 26 || Math.abs(y - gy) > 10 || (e.x != null && off > r.movers[e.to.m].w / 2 - 8)) return false; }
    if (w().gim && path) {
      for (let j = 0; j < path.length; j += 3) for (const dy of [4, 60, 120, BODY.h - 4]) for (const dx of [-BODY.w / 2, BODY.w / 2]) { const c = cell(path[j][0] + dx, path[j][1] - dy); if ((c === 't' || c === 'T') && beatUp(c, j) > 0) return false; }
      if (e.to && e.to.kind === 's') { const c = cell(e.to.x, e.to.y + 4); if ((c === 't' || c === 'T') && (beatUp(c, path.length - 4) <= 0 || beatUp(c, e.f) < Math.max(0.35, to >= 0 && r.labels[to].s.r < 104 ? (r.labels[to].s.r - 4) / 60 : 0))) return false; }
    }
    return true;
  }
  const paths = new WeakMap();
  const pathOf = (l, e) => { let q = paths.get(e); if (!q) { q = r.trace(l.s, l.node, e); paths.set(e, q); } return q; };

  // ---- 動き（yield で1コマ進む） ----
  const blown = (p) => r.winds.find((q) => q.dir !== 'up' && (!w().gim || w().gim.linked(q.link)) && p.x > q.x && p.x < q.x + q.w && p.y > q.y && p.y - p.h * 0.5 < q.y + q.h);
  // x へ歩いて止まる。base：動く床に乗っているときの、床の位置
  function* goX(xOf, max = 240) {
    for (let i = 0; i < max; i += 1) {
      const p = P(), d = xOf() - p.x, gust = blown(p), v = p.vx + (gust ? (gust.dir === 'right' ? 260 : -260) : 0), slide = w().slideAt && w().slideAt(p);
      if (!p.onGround && i > 6) return false;
      if (Math.abs(d) < 4 && Math.abs(v) < 40) { ax(0); return true; }
      if (slide && Math.abs(d) < 26 && (i > 2 || Math.abs(d) < 12)) { ax(0); return true; }
      if (gust && Math.abs(d) < 10 && i > 0) return true; // 横風の中では、ぴたりと止まれない
      const acc = w().slipAt(p) ? 640 : 4200, stop = (v * v) / (2 * acc) + Math.abs(v) / 60;
      if (Math.sign(v) === Math.sign(d) && Math.abs(d) <= stop) ax(0); else if (Math.abs(d) < 10 && i % 3) ax(0); else ax(Math.sign(d));
      if (p.hitWall && [30, 90, 140].some((h) => cell(p.x + p.hitWall * 50, p.y - h) === 'B')) set('KeyX', i % 24 < 3); else set('KeyX', false);
      yield;
    }
    ax(0); return false;
  }
  // 2コマ先にいる所。輪で跳ぶ先が見えていても、まだ輪に入っていなければ、入る向きのまま進む
  const ahead = (path, f, p) => {
    const n = Math.min(path.length - 1, f + 1);
    for (let j = Math.max(1, f - 8); j <= n; j += 1) { const a = path[j - 1], b = path[j]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 60 && Math.abs(p.x - a[0]) + Math.abs(p.y - a[1]) < Math.abs(p.x - b[0]) + Math.abs(p.y - b[1])) return [a[0] + (j > 1 ? Math.sign(a[0] - path[j - 2][0]) * 40 : 0), a[1]]; }
    return path[n] || [p.x, p.y];
  };
  const plannedAx = (prof, f) => { for (const [n, a] of prof.ax || []) if (f < n) return a; return 0; };
  function* fly(l, e) {
    used.set(e, (used.get(e) || 0) + 1);
    const path = pathOf(l, e), prof = e.prof, hit = e.hits && e.hits[0], n = l.node;
    note(`${e.act} → ${e.to ? e.to.key : e.pit ? '穴' : 'ゴール'}（${e.f}コマ）`);
    const spring = n.kind === 'p', lastP = P().x;
    for (let i = 0; i < 30 && prof.jump && P().move && P().moveT < P().move.cancel; i += 1) { ax(0); yield; } // 弾をうった直後は、すぐには跳べない
    for (let f = 0; f < Math.max(420, path.length + 120); f += 1) {
      const p = P();
      if (f > 3 && (p.onGround || p.ride || p.dead)) { if (!(prof.walk && f < 40 && Math.abs(p.y - n.y) < 6 && !(e.to && e.to.kind === 'm' && p.ride))) break; }
      if (f > 3 && !(spring && f < 20) && p.vy < -1200) break;
      if (e.to && e.to.kind === 'a' && f >= e.f - 2) break;
      if (Math.abs(p.x - lastP) > 6 * T && f > path.length + 30) break;
      const g = ahead(path, f, p), err = g[0] - (p.x + p.vx / 30);
      let d = Math.abs(err) > 9 ? Math.sign(err) : f < path.length ? plannedAx(prof, f) : 0;
      if (prof.walk && p.onGround) d = prof.walk;
      if (hit && (f === hit.f || f === hit.f + 1)) { d = hit.face; set(hit.hit ? 'KeyX' : 'KeyC', true); } else if (hit) { set('KeyX', false); set('KeyC', false); }
      ax(d);
      if (prof.jump) set('KeyZ', (f < prof.rel && (f < 3 || p.vy < 0) && !(prof.dj && f >= prof.dj - 2)) || (prof.dj && f >= prof.dj && f < prof.dj + 14));
      if (prof.drop) { set('ArrowDown', f < 4); set('KeyZ', f >= 1 && f < 4); }
      if (n.kind === 'a') set('ArrowDown', !!prof.down);
      yield;
    }
    for (const k of ['KeyZ', 'KeyX', 'KeyC', 'ArrowDown']) set(k, false);
    yield;
  }
  function* shoot(l, q) {
    if (l.node.kind === 's' && !(yield* goX(() => l.node.x))) return;
    if (P().facing !== q.face) { ax(q.face); yield; ax(0); yield; yield; }
    note(`${q.hit ? '打撃' : '弾'}（${q.face > 0 ? '右' : '左'}${q.dy ? '上' : ''}${q.low ? 'しゃがみ' : ''}） ${sig(state())} ${l.node.key} 残り${Math.round(left[l.i])}`);
    const before = sig(state());
    if (q.dy) { set('ArrowUp', true); if (q.dx) ax(q.face); }
    if (q.low) { set('ArrowDown', true); yield; yield; }
    set(q.hit ? 'KeyX' : 'KeyC', true); yield; yield;
    free();
    const t0 = state().t.map((v) => v + 4);
    const drop = () => l.node.kind === 's' && !P().onGround; // 足もとを消して落ち始めたら、待たずに次へ
    for (let i = 0; i < 50 && !drop() && sig(state()) === before && !state().t.some((v, k) => k < 3 && v > t0[k]); i += 1) yield; // 時間で戻る玉は、入れ直しただけでは状態が変わらない
    if (cell(P().x, P().y + 4) !== 'C' && !state().t.some((v) => v > 0)) for (let i = 0; i < 26 && !drop(); i += 1) yield; // 玉が続けて動かない間（0.4秒）を過ぎるまで
  }

  const sameState = (a, b) => a.s.kg === b.s.kg && a.s.dr === b.s.dr && a.s.P === b.s.P;
  // 1手ぶん。戻り値なし。進めなくなったら throw
  function* play() {
    let lost = 0, best = Infinity, stale = 0, waited = 0;
    for (;;) {
      const s = state(); let l = P().dead ? null : here(s);
      if (!l) {
        if (P().onGround) ax(0);
        lost += 1;
        if (lost > 600) throw new Error(`道を見失った (${(P().x / T).toFixed(1)}, ${(P().y / T).toFixed(1)}) ${sig(s)}`);
        yield; continue;
      }
      lost = 0;
      if (left[l.i] < best - 20) { best = left[l.i]; stale = 0; } else if ((stale += 1) > 4000) throw new Error(`進まない (${(P().x / T).toFixed(1)}, ${(P().y / T).toFixed(1)}) ${sig(s)}`);
      let o = bestOf(l);
      for (let i = 0; i < 4 && o.edge.beat === 'near'; i += 1) { const l1 = r.labels[o.to], o1 = bestOf(l1); if (!o1 || !(o1.edge.act === 'fly' || o1.edge.beat === 'near')) break; l = l1; o = o1; } // 入れかわる少し前に跳ぶ：間（ま）は timed が合わせる
      const e = o.edge, n = l.node;
      if (log && stale > 200 && stale % 400 < 3) note(`迷い中 ${n.key} ${e.act} → ${o.to} ${e.to ? e.to.key : ''} 残り${left[l.i]}`);
      if (n.kind === 'm') {
        // 床に乗っている：出口までの先を見て、立つ位置を決める
        let q = l, ex = o;
        for (let i = 0; i < 300 && ex && ex.to >= 0 && ex.edge.act === 'ride'; i += 1) { q = r.labels[ex.to]; ex = bestOf(q); }
        const L = liftOf(n.m), goalLeft = ex ? (ex.to < 0 ? 0 : left[ex.to]) : Infinity;
        let go = null;
        for (const c of [...(l.ends || []).map((v) => ({ edge: v, to: -1 })), ...(l.out || [])]) {
          if (!['fly', 'step', 'shot'].includes(c.edge.act)) continue;
          if ((c.to < 0 ? 0 : left[c.to]) + again(c.edge) > goalLeft + 6 + waited * 0.15) continue;
          if (c.edge.act === 'shot') { if (ex.edge.act === 'shot') go = c; continue; }
          if (nearK(n.m)[1] > 9) continue;
          if (c.edge.act === 'fly' && Math.abs(P().x - (L.x + c.edge.x0 - n.x)) > (Math.abs(c.edge.x0 - n.x) > r.movers[n.m].w / 2 ? 1e9 : 9)) continue;
          if (!timed(c.edge, c.edge.act === 'fly' ? pathOf(l, c.edge) : null)) continue;
          if (!go || (c.to < 0 ? 0 : left[c.to]) + again(c.edge) < (go.to < 0 ? 0 : left[go.to]) + again(go.edge)) go = c;
        }
        if (go) {
          waited = 0;
          if (go.edge.act === 'fly') { if (Math.abs(go.edge.x0 - n.x) > r.movers[n.m].w / 2) { const d = Math.sign(go.edge.x0 - n.x); for (let i = 0; i < 40 && P().ride; i += 1) { ax(d); yield; } } yield* fly(l, go.edge); } else if (go.edge.act === 'shot') yield* shoot(l, go.edge.shot); else { for (let i = 0; i < 60 && P().ride === L; i += 1) { ax(Math.sign(go.edge.to.x - P().x) || 1); yield; } }
          continue;
        }
        waited += 1;
        let off = ex && ex.edge.act === 'fly' ? ex.edge.x0 - q.node.x : 0;
        const lim = r.movers[n.m].w / 2 - 6; off = Math.max(-lim, Math.min(lim, off));
        const p = P(), d = L.x + off - p.x, stop = (p.vx * p.vx) / 8400 + Math.abs(p.vx) / 60;
        ax(Math.abs(d) < 5 || (Math.sign(p.vx) === Math.sign(d) && Math.abs(d) <= stop) || (Math.abs(d) < 12 && waited % 3) ? 0 : Math.sign(d));
        yield; continue;
      }
      if (n.kind === 'a') {
        // 跳び出すのは、上向きの勢いが付いてから。頭が壁の下の面に付いていると勢いが付かないので、進まない間（stale）が続いたら、そのまま出る
        // 風の下の端で、出たり入ったりして進まないとき：下を押し続けて、まっすぐ下へ抜ける
        const sink = stale > 90 && (l.out || []).filter((c) => c.edge.prof?.down && c.edge.to?.kind !== 'a').sort((x, y) => left[x.to] - left[y.to])[0];
        if (sink) { stale = 0; yield* fly(l, sink.edge); continue; }
        if (e.act === 'fly') { const p = P(); if (Math.abs(p.x - n.x) < 14 && Math.abs(p.y - n.y) < 26 && (e.prof?.down || p.vy < -380 || stale > 45) && timed(e, pathOf(l, e))) { yield* fly(l, e); continue; } }
        let q = l, ex = o; for (let i = 0; i < 4 && ex && ex.to >= 0 && ex.edge.act === 'float'; i += 1) { q = r.labels[ex.to]; ex = bestOf(q); }
        const p = P(), dx = q.node.x - p.x;
        ax(Math.abs(dx) < 8 ? (Math.abs(p.vx) > 60 ? -Math.sign(p.vx) : 0) : Math.sign(dx - p.vx * 0.08));
        set('ArrowDown', q.node.y > p.y + (ex?.edge.prof?.down ? 0 : e.act === 'fly' ? 26 : 8)); // 跳び出す所まで来たら、押さずに上向きの勢いを待つ
        yield; set('ArrowDown', false); continue;
      }
      if (e.act === 'walk') {
        let q = l, x = o;
        for (let i = 0; i < 400 && x && x.edge.act === 'walk' && x.to >= 0 && !x.edge.warp && x.edge.to.kind === 's' && x.edge.d === e.d && sameState(q, l); i += 1) { q = r.labels[x.to]; x = bestOf(q); }
        if (q !== l) { yield* goX(() => q.node.x, 1200); yield; if (!sameState(q, l)) for (let i = 0; i < 24 && P().onGround && sig(state()) === sig(s); i += 1) { ax(e.d); yield; } if (x && x.to < 0 && x.edge.act === 'walk') { for (let i = 0; i < 30; i += 1) { ax(x.edge.d); yield; } } continue; }
        // ばね・輪・ゴールへ歩いて入る
        const x0 = P().x; used.set(e, (used.get(e) || 0) + 1); for (let i = 0; i < 90; i += 1) { ax(e.to?.kind === 'p' && Math.abs(P().vx) > 100 ? 0 : e.d); yield; if (P().vy < -1000 || Math.abs(P().x - x0) > 100) break; } ax(0); yield; continue;
      }
      if (e.act === 'float') { ax(0); yield; continue; } // 地面から、風に吹き上げられるのを待つ
      if (e.act === 'shot') { yield* shoot(l, e.shot); const l2 = r.labels[o.to], o2 = !P().onGround && bestOf(l2); if (o2 && o2.edge.act === 'fall') yield* fly(l2, o2.edge); continue; }
      if (e.beat) { const until = e.beat === 'near' ? r.labels[o.to].s.r : 0; ax(0); for (let i = 0; i < 130 && state().b === s.b && state().r > until && P().onGround; i += 1) yield; yield; continue; } // 時間の床が入れかわるまで
      if (e.act === 'fall') { yield* fly(l, e); continue; } // 足もとが消えた：予定の向きへ動きながら落ちる
      if (e.act === 'wait') { ax(0); const b = sig(s); for (let i = 0; i < 1900 && sig(state()) === b; i += 1) yield; continue; }
      if (e.act === 'step') { // 足もとの高さへ来た動く床へ
        if (!(yield* goX(() => n.x))) continue;
        for (let i = 0; i < 1500; i += 1) { const [x, y] = liftIn(e.to.m, 6), [gx, gy] = r.movers[e.to.m].at[e.to.k]; if (Math.hypot(x - gx, y - gy) < 24) break; yield; }
        note(`動く床 ${e.to.m} へ歩いて乗る`); used.set(e, (used.get(e) || 0) + 1);
        for (let i = 0; i < 50 && !P().ride; i += 1) { ax(Math.sign(liftOf(e.to.m).x - P().x) || 1); yield; }
        ax(0); continue;
      }
      const f = e.act === 'pit' ? e.via : e;
      if (n.kind === 's' && !(yield* goX(() => n.x))) continue;
      if (f.act === 'fly' && n.kind === 's') {
        // 着く先の都合に合わせて待つ。同じくらい良い着き先なら、どれでもよい
        let pick = null, waitedAt = 0;
        const goal0 = o.to < 0 ? 0 : left[o.to], cs = f === e ? [o, ...(l.out || []).filter((c) => c !== o && c.edge.act === 'fly' && c.edge.to && c.edge.to.kind === 'm' && left[c.to] < left[l.i])] : [{ edge: f, to: o.to }];
        for (let i = 0; i < 720 && !pick; i += 1) {
          waitedAt = i; const late = i >= 600 || (/[tT]/.test(cell(P().x, P().y + 4)) && state().r <= 6); // 足もとの時間の床が、もう消える：予定ほど長く残っていなくても跳ぶ
          for (const c of cs) if ((c.to < 0 ? 0 : left[c.to]) <= goal0 + 10 + i * 0.2 && timed(c.edge, pathOf(l, c.edge), late ? -1 : c.to)) { pick = c; break; }
          if (!pick) { if (blown(P())) ax(Math.abs(P().x - n.x) < 4 ? 0 : Math.sign(n.x - P().x)); yield; if (!P().onGround || sig(state()) !== sig(s)) break; }
        }
        if (!pick) { if (waitedAt > 700) used.set(f, (used.get(f) || 0) + 1); continue; } // 待っても間（ま）が合わなければ、ほかの手を先に
        yield* fly(l, pick.edge); continue;
      }
      if (f.act === 'crumble') { for (let i = 0; i < 60 && P().onGround; i += 1) { ax(0); yield; } if (P().onGround) continue; }
      yield* fly(l, f);
      if (e.act === 'pit') for (let i = 0; i < 90; i += 1) yield;
    }
  }
  return { play, free, state, here };
}
