// おとの必殺技。ゲームの時計と実際の発生位置を使い、技の判定や回復は player.js に任せる。
import { assets } from '../assets.js';
import { BODY, DISP } from '../fonts.js';

const { sin, cos, PI } = Math;
const turn = 2 * PI;
const unit = n => Math.max(0, Math.min(n, 1));
const ease = n => { const t = unit(n); return t*t*(3-2*t); };
// 泡の位置はフレーム間で連続させる。ゲームの抽選も消費しない。
const seed = Array.from({ length: 128 }, (_, i) => {
  const v = sin(584.4*i+9.3)*3256.2;
  return v - Math.floor(v);
});

function oval(g, x, y, rx, ry, color, width = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, turn);
  if (width) { g.strokeStyle = color; g.lineWidth = width; g.stroke(); }
  else { g.fillStyle = color; g.fill(); }
}

function bubble(g, x, y, r, color = '#9af6ff') {
  oval(g, x, y, r, r, '#43dfff44');
  oval(g, x, y, r, r, color, 1.1);
  oval(g, x-r*.37, y-r*.37, r*.26, r*.22, '#fff');
}

function splash(g, x, y, f, duration, size) {
  const t = f/duration;
  if (t < 0 || t >= 1) return;
  for (let j = 0; j < 13; j++) {
    const a = turn * j / 13, reach = (seed[j]+.5)*t*size;
    const r = (2 + 3*seed[j+15]) * (1-t);
    oval(g, x+cos(a)*reach, y+sin(a)*reach*.88-size*t*(1-t), r, r*1.45, j%2 ? '#66edff' : '#efffff');
  }
}

// モックの斜め帯。顔と技名が重ならないよう、絵の範囲を技ごとに変える。
export function waterBand(g, img, opt, progress, fade) {
  g.save(); g.globalAlpha *= fade;
  g.fillStyle = '#040c20a6'; g.fillRect(0, 0, 1280, 720);
  g.beginPath(); g.moveTo(0, 215); g.lineTo(1280, 170);
  g.lineTo(1280, 435); g.lineTo(0, 480); g.closePath();
  g.strokeStyle = '#83eeff'; g.lineWidth = 5; g.stroke(); g.clip();
  g.fillStyle = '#192341'; g.fillRect(0, 150, 1280, 350);
  const [x, y, w] = opt.place;
  g.drawImage(img, x + 55*(1-progress), y, w, w*img.height/img.width);
  // 左は技名を載せる色面。絵の左の端は、この下に隠れる
  const tint = g.createLinearGradient(0, 0, 750, 0);
  tint.addColorStop(0, '#10486a'); tint.addColorStop(.62, '#152b4d'); tint.addColorStop(1, '#18274700');
  g.fillStyle = tint; g.fillRect(0, 150, 750, 350);
  for (let i=0; i<14; i++) bubble(g, 682*seed[i]+100*progress, 185+300*seed[i+16]-40*progress, 4+seed[i+32]*9, '#98f8ff77');
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#98f8ff'; g.font = '700 26px ' + BODY; g.fillText('必殺技', 114, 260);
  g.fillStyle = '#fff'; g.font = '900 78px ' + DISP; g.fillText(opt.title, 110, 347);
  g.restore();
}

// つないだ手から前へ広がる水流。８回の判定に合わせて水の輪が走る。
function stream(g, n, beam, pulses) {
  const f = n-11;
  if (f < 0 || f >= 45) return;
  const pressure = (.93+.07*cos(turn*f/5))*(1-ease((f-35)/10));
  g.save(); g.translate(beam.x - 24, beam.y);
  g.globalAlpha *= unit(2*pressure);
  const spread = beam.h*.5*pressure;
  const line = (k, reverse) => {
    for (let j=0; j<=66; j++) {
      const x = (reverse ? 66-j : j)*16, u = ease(x/128);
      const y = 56*(1-u) + (.08+.92*u)*(k*spread+5*sin(x*.043-f*.49+3*k)+3*cos(x*.092-f*.85+k));
      g.lineTo(x, y);
    }
  };
  for (const [w, color] of [[1,'#076dda9c'],[.82,'#109ff3bd'],[.62,'#1ed7efdc'],[.37,'#79faffba'],[.12,'#d8ffffed']]) {
    g.beginPath(); line(-w, false); line(w, true); g.closePath();
    g.fillStyle = color; g.fill();
  }
  g.lineCap = 'round';
  for (let j=-4; j<=4; j++) {
    g.beginPath(); line(j*.23, false);
    g.strokeStyle = j === 0 ? '#fff' : j%2 ? '#d3ffffbf' : '#8bfaff83';
    g.lineWidth = j === 0 ? 4 : 1.5 + seed[j+4]*2; g.stroke();
  }
  for (let j=0; j<28; j++) {
    const x = (seed[j]*1024+f*(18+12*seed[j+28]))%1024;
    const y = 56*(1-ease(x/128))+(seed[j+56]-.5)*spread*1.86*ease(x/80);
    if (j%3) bubble(g, x, y, 2+5*seed[j+84], '#f5ffffca');
    else oval(g, x, y, 9, 2.5, '#ffffffca');
  }
  for (const birth of pulses) {
    const age = n-birth;
    if (age >= 0 && age < 25) oval(g, 8+age*40, 52*(1-ease(age/4)), 8+age, 14+39*ease(age/4)+age, '#f0ffffca', 2);
  }
  g.restore();
}

// 柱ごとの底を実際に攻撃した地点へ固定する。カメラの移動や吹き飛んだ敵には追従させない。
function jet(g, x, t, i) {
  const fade = 1-ease((t-21)/14);
  const radius = (40 + 8*cos(i+t*.37))*fade;
  if (radius <= 0) return;
  g.save(); g.translate(x, 0); g.globalAlpha *= fade;
  const edge = (w, reverse) => {
    for (let j=0; j<=38; j++) {
      const d = (reverse ? 38-j : j)*16;
      g.lineTo(w*(radius+4*sin(.075*d-t*.54+i))+4*sin(.041*d-t*.46+i+w), -d);
    }
  };
  for (const [w, color] of [[1,'#087adb9c'],[.85,'#12bbecbe'],[.56,'#53f4ffd1'],[.21,'#dcffffdb']]) {
    g.beginPath(); edge(-w,false); edge(w,true); g.closePath(); g.fillStyle = color; g.fill();
  }
  for (const w of [-.95,-.55,.35,.91]) {
    g.beginPath(); edge(w,false); g.lineWidth = 2; g.strokeStyle = '#f2ffffcf'; g.stroke();
  }
  for (let j=0; j<14; j++) {
    const y = (seed[i*14+j]*610+19*t)%610;
    bubble(g, (seed[j+18]-.5)*radius*2.6, -y, 2+4*seed[j+49], '#edffffdd');
  }
  splash(g, 0, -14, t, 18, 76);
  oval(g, 0, -5, radius*1.26, 8, '#c5ffff', 3);
  g.restore();
}

function tea(g, n) {
  if (n >= 13 && n <= 22) {
    const count = Math.min(3, 1+Math.floor((n-13)/3));
    for (let i=0; i<count; i++) oval(g, -9+9*i, -174, 2.4, 2.4, '#fffbe6');
  }
  if (n >= 10 && n <= 23) {
    g.lineWidth = 1.6; g.strokeStyle = '#fff5d3d9';
    for (let j=0; j<2; j++) {
      g.beginPath();
      for (let d=0; d<20; d++) g.lineTo(25+7*j+1.7*sin(.34*d-n*.46+j), -73-d);
      g.stroke();
    }
  }
  for (let j=0; j<12; j++) {
    const u = (j/12+n/90)%1;
    bubble(g, -71+182*seed[j+6], -24-181*u, 1.6+3*seed[j+73], '#bcf8e9b7');
  }
  splash(g, 84, -51, n-6, 9, 26);
  splash(g, 55, -54, n-38, 11, 30);
  splash(g, 16, -60, n-42, 17, 66);
}

// 動作の絵だけ30fpsにまとめ、水や反動はゲームと同じ60Hzで進める。
const cells = {
  beam:   [4,316,276,88,268],
  pillar: [7,304,372,88,367],
  tea:    [6,304,266,88,260],
};
function pose(g, img, kind, n, drift) {
  const [cols,w,h,x,y] = cells[kind];
  let i = Math.floor((n-1)/2);
  if (kind === 'beam') {
    if (n < 6) i = [7,6,5,4,3][n-1];
    else if (n < 11) i = Math.floor((n-5)/2);
    else if (n < 48) i = n%5 === 1 || n%5 === 2 ? 1 : 2;
    else i = [0,0,3,4,5,6,7][Math.min(6, Math.floor((n-48)*.7))];
  }
  const sc = .85;
  const recoil = kind === 'beam' && n >= 11 && n < 48 ? 4-((n-11)%5) : 0;
  const u = i%cols*w, v = Math.floor(i/cols)*h;
  if (kind === 'pillar' && drift) {
    // 上昇中だけ、２人の間の透明な列で分けているかを実際の噴き出し口へ移す。
    const split = 158;
    g.drawImage(img, u, v, split, h, -x*sc, -y*sc, split*sc, h*sc);
    g.drawImage(img, u+split, v, w-split, h, (split-x)*sc+drift, -y*sc, (w-split)*sc, h*sc);
  } else g.drawImage(img, u, v, w, h, -x*sc-recoil, -y*sc, w*sc, h*sc);
}

export function createWater(p) {
  const columns = [], pulses = [];
  let beam = null;
  // 補助の柱も含め、ぬいの手前で実際に立った柱を選ぶ。近くになければ着水の泡だけ。
  function drift(n) {
    if (n <= 7 || n >= 32) return 0;
    let best = 0;
    for (const x of columns) {
      const dx = (x-p.x)*p.facing;
      if (dx >= 100 && dx <= 295 && (!best || dx < best)) best = dx;
    }
    return best ? (best-126)*ease((n-7)/8)*(1-ease((n-24)/8)) : 0;
  }
  function frame() { return Math.max(1, Math.round(p.specT*60)); }
  return {
    begin(kind) {
      columns.length = pulses.length = 0;
      beam = null;
      if (cells[kind]) assets.loadLazy('oto/'+kind, 'assets/ui/oto/'+kind+'.webp');
    },
    beam(x, y, dir, opt) { beam = { x: (x-p.x)*dir, y: y-p.y, h: opt.h+20 }; },
    pulse() { pulses.push(frame()); },
    pillar(x) { if (!columns.includes(x)) columns.push(x); },
    back(g) {
      if (p.spec !== 'pillar' && p.spec !== 'beam') return;
      const n = frame();
      g.save(); g.translate(p.x, p.y);
      if (p.spec === 'pillar') {
        columns.forEach((x, i) => jet(g, x-p.x, n-8, i));
        const spout = p.facing*(126 + drift(n));
        oval(g, spout, -4, 42*ease(n/7), 7, '#98f8ff', 2);
        for (const start of [5,8,31]) splash(g, spout, -9, n-start, 14, 56);
      } else if (beam) {
        g.scale(p.facing, 1); stream(g, n, beam, pulses);
      }
      g.restore();
    },
    draw(g) {
      if (!cells[p.spec]) return false;
      const img = assets.img('oto/'+p.spec), n = frame();
      g.save(); g.translate(p.x,p.y); g.scale(p.facing,1);
      if (img) pose(g, img, p.spec, n, p.spec === 'pillar' ? drift(n) : 0);
      if (p.spec === 'tea') tea(g,n);
      if (p.spec === 'beam') {
        if (n>=4 && n<55) {
          const r = (n<=10 ? 26*ease(n/10) : 33+4*cos(n*turn/5))*(1-ease((n-47)/8));
          if (n >= 11) {
            // 手元から前へ。いるかの顔は隠さない。
            g.save(); g.globalAlpha *= unit((55-n)/8);
            for (let j=0; j<4; j++) {
              const y = -63+j*3;
              g.beginPath(); g.moveTo(48,y);
              g.bezierCurveTo(78,y+6*sin(n*.6+j),111,y+6,165,y-12-6*j);
              g.lineWidth = j===1 ? 3.5 : 2;
              g.strokeStyle = j%2 ? '#98f8ffae' : '#efffffcd'; g.stroke();
            }
            g.restore();
          }
          oval(g, 48, -64, r*.53, r, '#91faff', 2);
          oval(g, 48, -64, r*.64, r+5, '#ffffffdc', 1.5);
          for (let i=0; i<7; i++) {
            const a = n*.12+i*turn/7;
            bubble(g, 48+cos(a)*r*.56, -64+sin(a)*r, 2.6);
          }
        }
        splash(g, 50, -62, n-11, 21, 64); splash(g, 54, -62, n-49, 17, 57);
      }
      g.restore();
      return !!img;
    },
  };
}
