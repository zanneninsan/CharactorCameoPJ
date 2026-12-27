import test from 'node:test';
import assert from 'node:assert/strict';
test('Erise concert adds one air jump and extends only blade attacks in either direction', async () => {
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  const {save}=await import('../src/save.js'),{assets}=await import('../src/assets.js'),{createPlayer,buildMoves}=await import('../src/player.js')
  save.load();save.data.char='erise';assets.charReady=()=>true
  const fx=new Proxy({},{get:()=>()=>{}})
  const input={released:()=>false,axisX:()=>0,axisY:()=>0,down:()=>false,pressed:()=>false,byMouse:()=>false}
  const w={fx,app:{audio:fx},enemies:[],hitEnemies:()=>0,hitShots(){},breakTiles(){},moveBody(){},say(){},onOneWay:()=>false}
  for(const learned of [false,true])for(const concert of [false,true]){
  save.skill=s=>s==='doubleJump'&&learned
  const p=createPlayer(w,400,400)
  if(concert)p.sp.startConcert()
  for(let i=0;i<4;i++)p.update(1/60,{...input,pressed:k=>k==='jump'})
  assert.equal(p.jumps,Number(learned)+Number(concert))
  p.sp.update(20.1,false);const n=p.jumps;p.update(1/60,{...input,pressed:k=>k==='jump'});assert.equal(p.jumps,n)
  }
  for(const id of ['a1','a2','a3','a4','up','air'])for(const facing of [-1,1]){
  let reach=[]
  for(const concert of [false,true]){
  const p=createPlayer(w,400,400)
  if(concert)p.sp.startConcert()
  p.facing=facing;p.moveId=id;p.move=buildMoves(p.char,p.stats)[id];p.moveT=p.move.hits[0].t0;p.hitSets=[new Set()];p.state='attack';p.onGround=id!=='air'
  p.update(.001,input)
  reach.push(Math.max(...p.atkRects.map(r=>id==='up'?p.y-r.y:facing===1?r.x+r.w-p.x:p.x-r.x)))
  }
  assert.ok(Math.abs(reach[1]/reach[0]-(['a1','a2'].includes(id)?1:1.5))<.001,id+reach)
  }
})

test('LAST LIVE! は、体力が3割を切ったときに1回だけ出る（ひるみ・必殺技で出し直さない）', async () => {
  const { createEncore } = await import('../src/erise-encore.js');
  let shown = 0, locked = false;
  const p = { x: 0, y: 0, hp: 100, maxHp: 100, dead: false, locked: () => locked };
  const e = createEncore(p, { fx: { text: () => { shown++; }, ring() {} }, app: { audio: { sfx() {} } } });
  const input = { down: () => false, byMouse: () => false };
  const step = (o = {}) => { Object.assign(p, o); e.update(1 / 60, input, false); };
  step(); assert.equal(shown, 0);
  step({ hp: 30 }); assert.equal(shown, 1);
  locked = true; step(); locked = false; step(); assert.equal(shown, 1, 'ひるんでも、出し直さない');
  step({ hp: 80 }); step({ hp: 20 }); assert.equal(shown, 2, '回復してから、また切ったら出る');
  step({ hp: 0, dead: true }); step({ hp: 20, dead: false }); assert.equal(shown, 3, 'やられたら、はじめから');
});

test('マウスを押しっぱなしでも、ため撃ちがたまる（連射の押し直しで切れない）', async () => {
  const { input } = await import('../src/input.js'), { createEncore } = await import('../src/erise-encore.js');
  const p = { x: 0, y: 0, hp: 100, maxHp: 100, dead: false, locked: () => false };
  const run = (frames) => {
    const e = createEncore(p, { fx: { text() {}, ring() {} }, app: { audio: { sfx() {} } } });
    const step = () => { input.step(); e.update(1 / 60, input, false); };
    input.setContext('play'); input._mouseOn = true;
    input._mouseHeld.add('shot'); input._mouseLatch.add('shot');
    let early = 0;
    for (let i = 0; i < frames; i++) { step(); early = Math.max(early, e.ready); }
    assert.equal(early, 0, '押している間は、まだ放たない');
    input._mouseHeld.delete('shot'); step();
    assert.ok(!e.ready || e.mouse, 'カーソルの向きへ撃つ');
    const got = e.ready; input.clear(); input._mouseOn = false; input.step();
    return got;
  };
  assert.deepEqual([run(6), run(40), run(70)], [0, 1, 2]);
});

test('マウスの連射の途中で離しても、ためた弾は必ず1回出る（撃ち直しの待ちで消えない）', async () => {
  const { input } = await import('../src/input.js'), { createPlayer } = await import('../src/player.js');
  const { save } = await import('../src/save.js'), { assets } = await import('../src/assets.js');
  save.data.char = 'erise'; assets.charReady = () => true;
  const fx = new Proxy({}, { get: () => () => {} }), miss = [];
  for (let frames = 62; frames <= 122; frames++) {
    let boosted = 0;
    const w = { fx, app: { audio: fx }, enemies: [], hitEnemies: () => 0, hitShots() {}, breakTiles() {}, moveBody() {}, say() {}, onOneWay: () => false,
      firePlayerShot: (...a) => { if (a.some((x) => x && x.full)) boosted++; } };
    const p = createPlayer(w, 400, 400); p.onGround = true; p.ammo = 9; // 和音（撃ち直しの待ちが長い）で連射する
    input.setContext('play'); input._mouseOn = true; input.mouseAim = { x: 1, y: 0, low: false, side: 1 };
    input._mouseHeld.add('shot'); input._mouseLatch.add('shot');
    for (let i = 0; i < frames + 60; i++) {
      if (i === frames) input._mouseHeld.delete('shot');
      input.step(); p.onGround = true; p.update(1 / 60, input);
    }
    input.clear(); input._mouseOn = false; input.step();
    if (boosted !== 1) miss.push(`${frames}コマ:${boosted}`);
  }
  assert.deepEqual(miss, []);
});

test('入力を止めている間（入力の札など）は、長押しの印が残らず、ため撃ちもたまらない', async () => {
  const { input } = await import('../src/input.js'), { createEncore } = await import('../src/erise-encore.js');
  const p = { x: 0, y: 0, hp: 100, maxHp: 100, dead: false, locked: () => false };
  const e = createEncore(p, { fx: { text() {}, ring() {} }, app: { audio: { sfx() {} } } });
  const step = () => { input.step(); e.update(1 / 60, input, false); };
  input.setContext('play'); input._mouseOn = true; input._mouseHeld.add('shot');
  step(); assert.equal(input.mouseShotHeld, true);
  input.compactShotHeld = true; // タッチの省略操作で長押ししている形
  input.hold(true);
  let most = 0;
  for (let i = 0; i < 90; i++) { step(); most = Math.max(most, e.ready); }
  assert.deepEqual([input.mouseShotHeld, input.compactShotHeld, most], [false, false, 0]);
  input.hold(false); step(); assert.equal(e.ready, 0, '止め終わっても、勝手に放たない');
  input.clear(); input._mouseOn = false; input.step();
});
