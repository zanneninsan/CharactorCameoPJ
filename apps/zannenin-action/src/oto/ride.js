import { assets, drawFrame } from '../assets.js';

// 布教所で１段ずつ上げる。抽選はゲージを消費した時だけ。
export const BUS_RATES = [2, 5, 10, 15, 20];
export function busRate(level) {
  return BUS_RATES[Math.min(BUS_RATES.length - 1, Math.max(0, level | 0))];
}

export function createRide(p, world, save) {
  let rare = false, hits = 0;
  return {
    get rare() { return rare; },
    get damage() { return rare ? 100 : 160; },
    reset() { rare = false; hits = 0; },
    begin(roll = Math.random()) {
      rare = roll * 100 < busRate(save.skill('otoBus'));
      // カットイン中に、今回の乗員とクジラだけを読む。
      for (const key of ['r0', 'r1', ...(rare ? ['bus', 'friends'] : ['w2'])]) {
        assets.loadLazy('oto/' + key, 'assets/ui/oto/' + key + '.webp');
      }
    },
    update(t) {
      // 合計の基礎威力は通常と同じ。弾消し・地形破壊・大きな停止は本体の初撃のみ。
      if (!rare || world.cleared || hits >= 3 || t < .79 + hits * .21) return;
      hits++;
      world.hitEnemies({ x: world.camX - 120, y: world.camY - 200, w: 1520, h: 1200 },
        { dmg: 20, kb: [120, -240], stun: .5, special: true, ultimate: true,
          quiet: true, heavy: true, enemiesOnly: true, dir: p.facing }, null);
    },
    draw(g) { if (p.spec === 'ultimate') drawRide(g, p, rare); },
  };
}

const unit = t => Math.max(0, Math.min(1, t));
const ease = t => { const u = unit(t); return u*u*(3-2*u); };
const rand = k => { const v = Math.sin(k * 436.357 + 58) * 26429; return v - Math.floor(v); };

function wave(g, t, y, phase, color) {
  const grad = g.createLinearGradient(0, y-20, 0, y+95);
  grad.addColorStop(0, color); grad.addColorStop(1, '#103578');
  g.fillStyle = grad; g.strokeStyle = '#d6ffff'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(-10, 740);
  for (let x = -10; x <= 1300; x += 5) {
    const v = x - t * (18 + phase * 4);
    g.lineTo(x, y + 23 * (Math.sin(v * 0.012 + phase) + 0.41 * Math.sin(v * 0.034) + 0.12 * Math.cos(v * 0.095)));
  }
  g.lineTo(1300, 740); g.stroke(); g.fill();
}

function drawRide(g, p, rare) {
  const t = p.specT * 30;
  if (p.spec !== 'ultimate' || t <= 0 || t >= 43) return;
  const crouch = t < 9 || t > 23;
  const whale = assets.img(rare ? 'oto/bus' : 'oto/w2');
  const rider = assets.img(crouch ? 'oto/r0' : 'oto/r1');
  if (!whale || !rider) return;
  const wake = ease(t/6) * (1 - ease((t-28)/15));
  g.save();
  if (p.facing < 0) { g.translate(1280, 0); g.scale(-1, 1); }
  g.globalAlpha = wake;
  const sea = g.createLinearGradient(0, 0, 0, 720);
  sea.addColorStop(0, '#06224a99'); sea.addColorStop(.65, '#067baa9c');
  sea.addColorStop(1, '#044382dd');
  g.fillStyle = sea; g.fillRect(0,0,1280,720);
  wave(g,t,566,0,'#44ceffa8');
  if (rare) {
    const u = unit((12-t)/12), v = unit((t-18)/16);
    const x = 20 - 1160*u**1.5 + 62*ease((t-12)/6) + 1380*v**1.5;
    const y = 155 + 260*u**2 - 14*ease((t-9)/10) + 100*v;
    g.save(); g.translate(x,y); g.scale(1220/2380,1220/2380);
    g.drawImage(whale,0,0,2380,920);
    g.save(); g.translate(1429,268); g.rotate(-.15);
    const h = crouch ? 385 : 465, w = rider.width/rider.height*h;
    g.drawImage(rider,-w*.47,-h,w,h); g.restore();
    drawFrame(g,'oto/p-move',t < 14 ? 0 : 2,943,423,1.04);
    drawFrame(g,'oto/p-oto-swim',t < 15 ? 2 : 5,1808,214,1.04);
    g.restore();
    const friends = assets.img('oto/friends');
    if (friends && t > 19) {
      const s = unit((t - 19)/23);
      g.drawImage(friends, -1100 + 2490*s, 168 - 70*Math.sin(Math.PI*s), 1056, 465);
    }
  } else if (t < 35) {
    const enter = unit((12-t)/12), exit = unit((t-17)/16);
    const x = -14 - 825*enter**1.55 + 90*ease((t-12)/6) + 1420*exit**1.6;
    const y = 375 + 255*enter**2 - 20*ease((t-9)/10) + 313*exit**2;
    g.save(); g.globalAlpha = 1;
    g.translate(x+515,y); g.rotate(-0.052-0.24*enter+0.37*exit); g.translate(-515,0);
    for (let i = 0; i < 19; i++) {
      const a = rand(i)*530 - 230, b = 135 + rand(i+200)*139, length = 100 + rand(i+333)*380;
      g.beginPath(); g.moveTo(a-length,b-90);
      g.quadraticCurveTo(a-44,b-8,a+190,b-6); g.quadraticCurveTo(a-21,b+70,a-length,b-90);
      g.fillStyle = ['#0e87ded6','#87faffdc','#ffffffcd'][i%3]; g.fill();
    }
    g.drawImage(whale,0,-41,1030,1030*whale.height/whale.width);
    const h = crouch ? 263 : 316, w = rider.width/rider.height*h;
    g.drawImage(rider,568-w*0.47,14-h,w,h);
    const hop = t >= 12 && t < 20 ? Math.floor((t-12)/2) : 0;
    drawFrame(g,'oto/p-move',[0,2,2,4][hop],306,72-[0,22,16,0][hop],0.714);
    const f = t < 8 ? 2 : t < 22 ? 5 : 3;
    drawFrame(g,'oto/p-oto-swim',f,850,(500-295)*0.411 - 77 - Math.sin(t*0.42)*4,0.822);
    g.restore();
  }
  wave(g,t,634,1,'#4de2fbdd'); wave(g,t,681,2,'#0089e5');
  for (let i = 0; i < 65; i++) {
    const u = (t*1.6 + rand(i+300)*32)%32/32, r = rand(i);
    const x = rand(i+135)*1500 + u*180 - 170, y = 652 - r*(i%4 ? 145 : 350)*4*u*(1-u);
    g.fillStyle = i%3 ? '#d2ffffec' : '#62e1ffcc';
    g.beginPath(); g.ellipse(x,y,1.3+r*4,3+r*11,0.55+u*2.15,0,2*Math.PI); g.fill();
  }
  g.restore();
}
