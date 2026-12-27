// エリセの自機専用。押した瞬間の通常弾は残し、長押しから離したときに追加で放つ。
const TAU = 2 * Math.PI;
const pink = '#ff80c9', mint = '#65fff2';
export const finale = p => p.hp > 0 && p.hp <= p.maxHp * 0.3;
export function createEncore(p, world) {
  let held = 0, pending = 0, wait = 0, mouse = false, low = false;
  const drop = () => { held = pending = wait = 0; mouse = false; }; // ためだけを消す
  const reset = () => { drop(); low = false; };
  const level = () => held >= 1 ? 2 : held >= 0.45 ? 1 : 0;
  return {
    reset,
    update(dt, input, fast) {
      if (p.dead) { reset(); return; }
      if (p.locked()) { drop(); return; } // low は残す：ひるむ・必殺技のたびに「LAST LIVE!」を出し直さない
      if (finale(p) && !low) world.fx.text(p.x, p.y - 260, 'LAST LIVE!', { color: pink, size: 26, life: 1 });
      low = finale(p);
      if (input.down('shot') || input.compactShotHeld || input.mouseShotHeld) {
        if (!held) mouse = input.byMouse('shot');
        const before = level();
        held = Math.min(1, held + dt * (fast ? 1.6 : 1));
        if (level() !== before) {
          world.fx.ring(p.x, p.y - 110, { r0: 100, r1: 12, color: level() === 2 ? pink : mint, life: 0.22, width: 6 });
          world.app.audio.sfx('shot', { vol: 0.28 });
        }
      } else if (held) {
        pending = level(); held = 0; wait = 0.25;
      }
      if (!(p.shotCd > 0)) wait -= dt; // 前の弾の撃ち直しを待つ間は、ためた分を消さない
      if (wait <= 0) pending = 0;
    },
    get ready() { return pending; },
    get mouse() { return mouse; },
    take() {
      const full = pending === 2;
      pending = 0;
      return { dmg: full ? 3 : 1.6, r: full ? 2 : 1.45, pierce: full ? 5 : 2, full };
    },
    draw(g) {
      if (p.dead || p.locked() || (!low && held < 0.12)) return;
      g.save();
      g.translate(p.x, p.y - (p.crouch ? 70 : 125));
      const t = world.time;
      if (low) {
        for (let i = 0; i < 7; i++) {
          const k = (t * 0.6 + i / 7) % 1;
          g.globalAlpha = Math.sin(k * Math.PI);
          heart(g, Math.sin(i * 42 + t) * 66, 100 - k * 210, 7 + k * 4, pink);
        }
      }
      if (held >= 0.12) {
        g.globalAlpha = 0.88;
        g.lineWidth = 4;
        g.strokeStyle = level() === 2 ? pink : mint;
        g.beginPath(); g.arc(0, 0, 84, -Math.PI / 2, TAU * held - Math.PI / 2); g.stroke();
        for (let i = 0; i < 1 + level() * 2; i++) {
          const a = t * 4 + TAU * i / (1 + level() * 2);
          heart(g, 84 * Math.cos(a), 84 * Math.sin(a), 12, i % 2 ? mint : pink);
        }
      }
      g.restore();
    },
  };
}
function heart(g, x, y, r, color) {
  g.save(); g.translate(x, y); g.scale(r, r);
  g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 0.13;
  g.beginPath(); g.moveTo(0, 0.85);
  g.bezierCurveTo(-1.95, -0.38, -0.52, -1.24, 0, -0.46);
  g.bezierCurveTo(0.52, -1.24, 1.95, -0.38, 0, 0.85);
  g.closePath();
  g.fill(); g.stroke(); g.restore();
}
export function heartBurst(g, x, y, age, radius) {
  if (age < 0 || age >= 0.65) return;
  g.save(); g.translate(x, y);
  const k = age / 0.65;
  g.globalAlpha = 1 - k * k;
  const r = radius * (0.22 + 0.78 * (1 - (1 - k) ** 3));
  for (let i = 0; i < 36; i++) {
    const a = i * TAU / 36;
    heart(g, r * Math.sin(a) ** 3, -r * (13 * Math.cos(a) - 5 * Math.cos(2*a) - 2 * Math.cos(3*a) - Math.cos(4*a)) / 16, 10 + 7 * k, i % 2 ? mint : pink);
  }
  g.restore();
}

// 光刃を出す4コマ。起点は p-attack のマイク先端（足元基準、右向き）。
// 判定の奥行きと描画の先端に同じ座標を使う。
const bladePoses = {
  a3: [88, -151, -0.35],
  a4: [98, -132, 0],
  up: [46, -210, -Math.PI / 2],
  air: [87, -63, 0.77],
};

export function concertBlade(p, rect) {
  const pose = bladePoses[p.moveId];
  if (!pose) return null;
  const [mx, my, angle] = pose;
  const x = mx / p.squash, y = my * p.squash;
  const vertical = p.moveId === 'up';
  const reach = vertical ? p.y - rect.y : rect.w + (p.facing > 0 ? rect.x - p.x : p.x - rect.x - rect.w);
  const dx = vertical ? 0 : reach * 1.5 - x;
  const dy = vertical ? -reach * 1.5 - y : dx * Math.tan(angle);
  return { x, y, dx, dy };
}

// 斜めの光刃を大きな長方形で囲むと、刃が届かない上下の敵まで巻き込んでしまう。
export function bladeRects(p, blade) {
  const { x, y, dx, dy } = blade;
  const steps = dx && dy ? Math.ceil(Math.hypot(dx, dy) / 26) : 1;
  const boxes = [];
  for (let j = 0; j < steps; j++) {
    const ax = p.x + p.facing * (x + dx * j / steps), ay = p.y + y + dy * j / steps;
    const bx = ax + p.facing * dx / steps, by = ay + dy / steps;
    const pad = 12;
    boxes.push({ x: Math.min(ax, bx) - (dx ? 0 : pad), y: Math.min(ay, by) - (dy && !dx ? 0 : pad),
      w: dx ? Math.abs(bx - ax) : pad * 2, h: Math.abs(by - ay) + (dy && !dx ? 0 : pad * 2) });
  }
  return boxes;
}

export function drawConcertBlade(g, p, blade) {
  const { x, y, dx, dy } = blade;
  const length = Math.hypot(dx, dy);
  g.save();
  g.translate(p.x, p.y); g.scale(p.facing, 1); g.translate(x, y); g.rotate(Math.atan2(dy, dx));
  const glow = g.createLinearGradient(0, 0, length, 0);
  glow.addColorStop(0, mint); glow.addColorStop(0.6, '#58dfff'); glow.addColorStop(1, pink);
  g.shadowColor = mint; g.shadowBlur = 16;
  for (const [width, color] of [[15, glow], [6, '#efffff']]) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, -width * 0.48);
    g.lineTo(32, -width); g.lineTo(length, 0); g.lineTo(32, width); g.lineTo(0, width * 0.48);
    g.closePath(); g.fill();
  }
  g.shadowColor = pink; g.shadowBlur = 9;
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
  heart(g, length - 23, 0, 9, pink);
  g.restore();
}
