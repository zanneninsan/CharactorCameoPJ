import { assets } from '../assets.js';

// 元の絵の余白によらず、飛行姿勢の中心を攻撃判定に合わせる。
function sprite(g, name, i, height) {
  const s = assets.sheet('oto/' + name);
  if (!s) return;
  const b = s.bbox[i], w = b.w * height / b.h;
  g.drawImage(s.img, i % s.cols * s.cw + b.x, Math.floor(i / s.cols) * s.ch + b.y,
    b.w, b.h, -w/2, -height/2, w, height);
}

const LOW_X = [168, 98]; // 足払い・すべりこみの絵の中で、ぬいの足もと（p.x）に置く横の位置

// シャチの6つの姿：0 上突き・1 横突き・2 もどり・3 飛びこみ・4 構え・5 足払い。
// 絵によって頭の大きさがちがうので、頭がそろう高さをコマごとに持つ（画面で見て決めた）。
const RUKA_H = [135, 96, 92, 100, 112, 104];
const HOLD = new Set(['a1', 'a2', 'a3', 'a4', 'csweep']); // 届いた所で止まる技。当たりが済んだら、ぬいの方へもどる

function ruka(g, q, angle, ready, back) {
  let i = 1, tilt = 0;
  if (back) i = 2;
  else if (ready) i = 4;
  else if (q.id === 'up' || q.id === 'airUp') { i = 0; tilt = .1 - angle; }
  else if (q.id === 'through' || q.id === 'airThrough') { i = 3; tilt = -.67; }
  else if (q.id === 'csweep') i = 5;
  if (back) g.scale(-1, 1); // ぬいの方（うしろ）を向いて もどる
  g.rotate(tilt);
  sprite(g, 'p-ruka-strike', i, RUKA_H[i]);
}

function flight(g, q) {
  const up = ['dup','adup'].includes(q.id), down = q.id === 'through' || q.id === 'airThrough';
  const rise = q.id === 'up' || q.id === 'airUp';
  const angle = up ? -.46 : down ? .42 : rise ? -.95 : 0;
  const ready = q.id === 'a4' && q.age < .09;
  const back = q.who && HOLD.has(q.id) ? Math.max(0, q.age - .26) : 0;
  g.save(); g.translate(q.x - q.dir * back * 260, q.y); g.scale(q.dir, 1);
  g.globalAlpha *= Math.min(1, (.44 - q.age) * 12);
  g.rotate(angle);
  if (!back) {
    g.fillStyle = q.who ? '#ff627f87' : '#40deff92';
    g.beginPath(); g.moveTo(-135, 14); g.quadraticCurveTo(-65,-26,-8,-19);
    g.lineTo(-14, 23); g.quadraticCurveTo(-81,-4,-135,14); g.fill();
  }
  if (q.who && assets.sheet('oto/p-ruka-strike')) ruka(g, q, angle, ready, back > 0);
  else if (up || rise || down || q.id === 'csweep') {
    g.rotate(up || rise ? .67 : down ? -.67 : 0);
    sprite(g, 'p-oto-strike', down ? 3 : q.id === 'csweep' ? 5 : 1, 108);
  } else sprite(g, 'p-oto-swim', ready ? 2 : 4, 90);
  g.restore();
}

function togetherFrame(p, carry) {
  if (p.state === 'dash') return Math.min(5, Math.floor(p.st * 30));
  if (p.moveId === 'akick') return 6 + Math.min(3, Math.floor(p.moveT * 24));
  if (carry) return p.vy < -170 ? 10 : p.vy < 0 ? 11 : 12 + Math.floor(p.animT * 7) % 6;
  return -1;
}

// blink：無敵の点滅で消えているコマ、glow：ゲージの光の濃さ（どちらも player.js が決める）。相棒は、点滅しない。
export function drawPair(g, p, shots, carry, blink = false, glow = 0) {
  if (p.dead || p.state === 'hurt' || p.state === 'win') return false;
  if (p.spec === 'ultimate' && p.specT > .2 && p.specT < 1.34 &&
      assets.img(p.partner.ride.rare ? 'oto/bus' : 'oto/w2') && assets.img('oto/r0') && assets.img('oto/r1')) return true;
  for (const q of shots) if (q) flight(g, q);
  const i = togetherFrame(p, carry);
  const sweep = p.moveId === 'csweep', slide = p.moveId === 'dslide';
  const sit = p.crouch && !sweep && !slide;
  const img = (i >= 0 || sit) && assets.img('oto/together');
  // このコマの自機を、ここで描くか（描かなければ、いつもの絵を player.js が描く）
  const mine = !!img || sweep || slide;
  g.save(); g.translate(p.x, p.y); g.scale(p.facing, 1);
  if (!shots[0] && !p.spec && !(img && i >= 0)) {
    g.save(); g.translate(91, (p.crouch ? -125 : -164) + Math.sin(p.animT * 4) * 6);
    sprite(g, 'p-oto-swim', 0, 107); g.restore();
  }
  if (mine && !blink) {
    body(g, p, img, i, sit, sweep);
    if (glow > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= glow; body(g, p, img, i, false, sweep); }
  }
  g.restore();
  return mine;
}

function body(g, p, img, i, shade, sweep) {
  g.save();
  if (img && i >= 0) {
    g.scale(.84, .84);
    g.drawImage(img, i % 5 * 372, Math.floor(i / 5) * 338, 372, 338, -104, -279, 372, 338);
  } else if (img) {
    // 立ち絵、着地の踏ん張りとは別に、座ったぬいの資料から抜いたコマを使う。
    const recoil = p.move?.fire && p.fired ? Math.max(0, 1-(p.moveT-.05)*9) : 0;
    if (shade) { g.fillStyle = '#080b1c77'; g.beginPath(); g.ellipse(0, 0, 40, 5, 0, 0, Math.PI*2); g.fill(); }
    g.translate(-5*recoil, 4);
    g.scale(.72, .72);
    g.drawImage(img, 3*372, 3*338, 372, 338, -104, -279, 372, 338);
  } else {
    // 足払い：前はいるかが払い、ぬいは後ろへぽてっと倒れて頭突き（足もとを軸に、起きた姿から倒れる）。すべりこみ：頭から前へ
    const s = assets.sheet('oto/p-oto-low'), i = sweep ? 0 : 1, k = .67; // ほかの動きの絵と同じ縮尺
    const fall = sweep ? Math.max(0, 1 - p.moveT / .06) : 0;
    g.rotate(.7 * fall * fall);
    if (s) g.drawImage(s.img, i * s.cw, 0, s.cw, s.ch, -LOW_X[i] * k, -s.ay * k, s.cw * k, s.ch * k);
  }
  g.restore();
}
