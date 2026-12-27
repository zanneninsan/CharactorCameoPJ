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
