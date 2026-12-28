import {faceArea,splashFace,take,faceResult} from './reactions.js'
import {observations,observe} from './observations.js'
export const LIMIT=12
// The first eye opening is the cue, even if the player has already moved on.
export const FIRST_EYE=1.98
export const FLIGHT_TIME=.96
const plea='……あたしも！　鉢ごと連れてって！'
export const allFled=(g,time=g.clock)=>g.seeds.length>0&&flightAge(g.sprout,g.seeds.at(-1),time)>=.65
export function flightAge(sprout,seed,time){
 if(sprout?.kind!=='curse')return -Infinity
 const open=sprout.born+FIRST_EYE
 return time-(seed.born<=open?open:seed.born+.36)
}
// Stop scoring at harvest. If the first opening or a late flower's escape
// would be cut off, show just that beat on a separate presentation clock.
export function escapeTail({sprout,seeds,clock}){
 if(sprout?.kind!=='curse'||!seeds.length)return null
 const left=FLIGHT_TIME-flightAge(sprout,seeds.at(-1),clock)
 if(left<.08)return null
 const end=clock+left
 return {from:Math.max(clock,end-FLIGHT_TIME-.38),end}
}
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const chars=s=>Array.from(new Intl.Segmenter('ja',{granularity:'grapheme'}).segment(s),a=>a.segment)
export const clean=s=>chars(s.normalize('NFC').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,12).join('')||'名無し'
export function rng(s){
 let x=2166136261
 for(const c of String(s)){x=Math.imul(x^c.codePointAt(0),16777619)}
 return ()=>((x=Math.imul(1664525,x)+1013904223>>>0)/4294967296)
}
export function species(name,hue){
 const r=rng(name),pick=a=>a[Math.floor(r()*a.length)]
 return {name,mark:chars(name).slice(0,2).join(''),hue:hue??pick([6,32,48,171,209,274,307,336]),petals:5+Math.floor(6*r()),
   tilt:r()-.5,round:.68+r()*.51,bend:.1+r()*.34,rate:1.1+r()*.65,
   cultivar:name+pick(['モドキ','ノカズラ','ダケ','ナデシコ','マンネンソウ','ノオトシゴ','ラン','ザクラ','ノツル','ソウ','ノハナ']),
   number:String(Math.floor(r()*100000)).padStart(5,'0')}
}
export const labels={top:'頭頂部',back:'後頭部',side:'側頭部',brow:'おでこ',nose:'鼻',mouth:'口元',eye:'目',L:'画面左の耳',R:'画面右の耳',cheek:'ほっぺ',pot:'植木鉢',air:'鉢のまわり',sprout:'双葉'}
const varieties=[
 {kind:'lily',name:'月灯りの百合',ending:'教祖に花を贈った。',line:'まあ……なんて綺麗な百合。',quote:'……これ、あたしに？'},
 {kind:'curse',name:'三度見草',ending:'花に顔を覚えられた。',line:'ひとつ、ふたつ……目？',quote:'待って。今、誰と目が合ったの？'},
 {kind:'deputy',name:'ジョウロネコ',ending:'自分の後任を育てた。',line:'まあ、お手伝いしてくれ……',quote:'おまえも口がわからんのか！'}
]
// In the neutral head frame, the eye openings sit over the globe centers.
export const eyeArea=(x,y)=>((Math.abs(x)-.30)/.186)**2+((y-1.797)/.102)**2<=1
const grows=z=>!faceArea(z)&&z!=='mouth'&&z!=='eye'&&z!=='sprout'
export const facePart=(x,y)=>y>1.98?'brow':Math.abs(x)<.128&&y>=1.494&&y<1.81?'nose':'cheek'
export function zone(x,y){
 if(Math.abs(x)<.232&&Math.abs(y-1.34)<.154)return 'mouth'
 if(eyeArea(x,y))return 'eye'
 if(Math.abs(x)>.52&&Math.abs(x)<.86&&y>1.45&&y<2.05)return x<0?'L':'R'
 if(Math.abs(x)<1.05&&y<1.09)return 'pot'
 if((x/.80)**2+((y-2.07)/1.07)**2<=1.06){
   return y>2.6?'top':Math.abs(x)>.615?'side':facePart(x,y)
 }
 return 'air'
}
const topKey=counts=>Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0]
// A drop gives the first visible tuft. On a continuous pour the full cut
// takes two seconds. Allow a short beat to release before the first bloom.
export const scalp=z=>z==='top'||z==='back'||z==='side'
const FULL=2.2,BLOOM=FULL+.58
export const hairPercent=g=>Math.floor(g.hair*100)
export const hairResult=g=>g.hair>0&&!g.seeds.length&&!g.sprout&&!g.wet.eye&&(!g.face||scalp(g.splash?.z))
export function start(spec){
 return {spec,observations:observations(),hair:0,dose:0,clock:0,active:0,presses:0,wet:{},seeds:[],sprout:null,face:null,seen:new Set(),energy:0,travel:0,trail:0,
   last:null,first:null,lastOn:0,since:0,stop:false,after:0,warning:false,touching:false,changes:0}
}
export function move(g,p,dt,on,random=Math.random,faceRandom=Math.random){
 const z=p.part??zone(p.x,p.y)
 dt=clamp(dt,0,LIMIT-g.clock);if(dt===0)return
 g.clock+=dt
 if(!on){g.touching=false;g.last=null;return}
 const fresh=scalp(z)&&(!g.touching||!scalp(g.last?.z))
 if(faceArea(z))splashFace(g,z,p,dt,!g.touching||g.last?.z!==z,faceRandom)
 if(!g.touching){g.presses++;g.touching=true;if(g.warning)g.stop=true}
 const d=g.last&&grows(g.last.z)?Math.min(Math.hypot(g.last.x-p.x,g.last.y-p.y),dt*6):0
 if(g.last?.z!==z){g.since=0;g.changes++}
 g.first??=z;g.since+=dt;g.active+=dt;g.lastOn=g.clock
 g.splash={x:p.x,y:p.y,z}
 g.wet[z]=(g.wet[z]||0)+dt
 observe(g,z,p,dt)
 if(g.warning)g.after+=dt
 if(g.wet.top>1.85)g.warning=true
 g.last={...p,z}
 // Draw once at first contact. Pauses, more water and sharing cannot reroll it.
 if(z==='sprout'&&!g.sprout){
   const index=Math.floor(random()*varieties.length)
   g.sprout={...varieties[index],index,born:g.clock-dt}
 }
 // Face reactions never fund later flowers, even across a drag.
 if(!grows(z))return
 let dtFlower=dt
 if(scalp(z)){
   g.dose+=dt+(fresh?.2:0)
   g.hair=g.dose>=FULL-1e-8?1:clamp(g.dose/FULL)
   if(g.hair===1)g.observations.fullAt??=g.clock-clamp(g.dose-FULL,0,dt)
   dtFlower=Math.min(dt,g.dose-BLOOM)
   if(dtFlower<1e-8)return
 }
 const travel=d*dtFlower/dt
 g.travel+=travel;g.trail+=p.x*dtFlower
 g.energy+=dtFlower*g.spec.rate+travel*.16
 while(g.seeds.length===0||g.energy>=1) {
   if(g.seeds.length>=28)return
   if(g.seeds.length)g.energy-=1
   g.seeds.push({x:p.x,y:p.y,z,yaw:p.yaw,base:p.base,born:g.seeds.length?g.clock-Math.min(dtFlower,g.energy/g.spec.rate):g.clock-dtFlower,i:g.seeds.length,angle:g.travel,flow:g.trail/g.active})
 }
}
export const haunted=g=>g.splash?.z==='sprout'&&g.sprout?.kind==='curse'&&g.clock-g.sprout.born>=6.75
export function reaction(g){
 if(faceArea(g.splash?.z)){
   const [line,after]=take(g)
   return g.clock-g.face.at<1.12?line:after
 }
 if(g.splash?.z==='sprout'){
   const age=g.clock-g.sprout.born
   if(haunted(g)){
     const name=g.spec.name
     return name+(name.endsWith('さん')?'':'さん')+'。今度は、あなたが目を閉じて。'
   }
   if(age<1.45)return 'あら、そっちの子に？'
   if(allFled(g)&&age<4.8)return plea
   return age<3.62?g.sprout.line:g.sprout.quote
 }
 if(scalp(g.splash?.z)&&g.dose<=BLOOM){
   if(!g.touching)return g.hair===1?'……今、鏡あります？':'えっ、そこで止めますの？'
   if(g.last.z==='back'&&g.since<.85)return '口、反対側ですわよ。'
   if(g.hair<.22)return 'お水は、お口に……ん？'
   if(g.hair<.58)return 'ちょっと、髪……！'
   if(g.hair<1)return '待って、もうちょっと。'
   return 'そこ！　そこで止めて！'
 }
 if(!g.touching){
   if(!g.active)return 'お水を一口、いただける？'
   if(g.splash?.z==='eye')return '……目に入ったんですけど！'
   if(allFled(g))return g.splash?.z==='mouth'?'……ふう。おいしい。':plea
   if(!g.seeds.length)return '……ふう。おいしい。'
   if(g.warning&&!g.stop)return '……止めてくださったのね。'
   if(g.clock-g.lastOn>1.6)return 'ちょっと。見てないで取って。'
   return 'これ、あなたのお顔ですの？'
 }
 if(g.last.z==='eye')return g.since<1.15?'目！　そこ、目ですわよ！':'目だって言ってんでしょ！'
 if(g.last.z==='mouth'){
   if(g.wet.eye&&g.since<1.3)return 'そうです。そっちが口です。'
   if(g.seeds.length)return 'そう、そこです。お花はもういいですから。'
   if(g.since<1.2)return 'あら、お優しい。'
   return g.since<4?'ごく、ごく……。':'……本当にお水だけくださるのね。'
 }
 if(g.stop&&g.since<1.3)return '今のは故意ですわね。'
 if(g.seeds.length>14)return 'もう点呼は諦めましたわ。'
 if(g.since>4)return 'そこ、もう満室ですってば！'
 if(g.travel>8&&g.changes>6)return '満遍なくやるな。'
 const where=g.last.z
 if(where==='back')return '口、反対側ですわよ。'
 if(where==='side')return 'そこからは飲めませんわよ。'
 if(where==='pot')return 'そこ、鉢ですわよ。'
 if(where==='air')return '……机まで育ててどうするの。'
 if(where==='L'||where==='R')return '聞こえますわ。水の音だけ。'
 if(g.warning)return 'もう、止めてくださる？'
 return g.seeds.length<=2?'……口、あるんですけど。':'待って。なんか生えた。'
}
export const angryResult=g=>!!g.wet.eye&&(!g.seeds.length||topKey(g.wet)==='eye'||g.splash?.z==='eye')
export function report(g){
 const n=g.seeds.length,zone=topKey(g.wet),where=labels[zone],duration=g.wet[zone]||0
 const sec=duration>0&&duration<.1?Math.max(.001,duration).toFixed(3):duration.toFixed(1)
 const angry=angryResult(g),perfect=n===0&&!g.hair&&g.wet.mouth>0&&!g.wet.eye&&!g.sprout&&!g.face
 const ml=g.active?Math.max(1,Math.round(g.active*364)):0,sip=perfect?ml:Math.round((g.wet.mouth||0)*364)
 const person=g.spec.name+(g.spec.name.endsWith('さん')?'':'さん')
 if(g.sprout){
   const {name,ending,index}=g.sprout
   const quote=n&&g.sprout.kind==='curse'?plea:g.sprout.quote
   const headline=person+'は、'+ending
   const others=n?'　ほか'+n+(g.sprout.kind==='curse'?'人、全員逃走。':'人。'):''
   const summary='双葉に'+Math.max(1,Math.round(g.wet.sprout*364))+'mL　'+name+'が育った。'+others
   return {n,where,sec,quote,ml,sip,perfect:false,angry:false,person,ending,headline,summary,
     discovery:name,number:String(index+1).padStart(2,'0'),
     text:headline+'\n「'+quote+'」\n'+summary+'\n#教祖に水をやるだけ'}
 }
 if(hairResult(g)){
   const percent=hairPercent(g),full=percent===100
   const ending=full?'教祖の発毛に成功した。':'教祖の髪を'+percent+'％で止めた。'
   const quote=full?'水道水でよかったんですの……？':percent<32?'あの、続きを。':'ここでやめるのが一番ひどい。'
   const headline=person+'は、'+ending
   const dose=(g.wet.top||0)+(g.wet.back||0)+(g.wet.side||0)
   const summary='頭に'+Math.max(1,Math.round(dose*364))+'mL。口に届いた水は'+sip+'mL。'
   return {n,where,sec,quote,ml,sip,perfect:false,angry:false,person,ending,headline,summary,percent,
     text:headline+'\n「'+quote+'」\n'+summary+'\n#教祖に水をやるだけ'}
 }
 if(faceResult(g)){
   const [,quote,ending,faceName]=take(g)
   const headline=person+'は、'+ending
   const summary=labels[g.face.z]+'で'+faceName+'。表情'+g.seen.size+'種類　口に届いた水は'+sip+'mL。'
   return {n,where,sec,quote,ml,sip,perfect:false,angry:false,person,ending,headline,summary,faceName,
     text:headline+'\n「'+quote+'」\n'+summary+'\n#教祖に水をやるだけ'}
 }
 let quote
 if(perfect)quote='……普通にありがとうございます。'
 else if(angry)quote=g.wet.eye<.25?'一滴でも、目は目。':'目薬だって一滴ですわよ。'
 else if(g.stop)quote='一度止めて、またかけましたわね。'
 else if(g.first==='mouth'&&g.warning)quote='最初の一口で、口の位置はご存じよね？'
 else if(g.clock-g.lastOn>5)quote='最後の'+(g.clock-g.lastOn).toFixed(1)+'秒、見てただけですよね。'
 else if(g.presses>5)quote=g.presses+'回も小分けにする意味、あります？'
 else if(g.travel>13)quote='ここまで来ると、もう洗車ですわ。'
 else if(zone==='back')quote='後頭部に口があると思いましたの？'
 else if(zone==='mouth')quote=g.first==='mouth'?'途中まで普通でしたのに。':'最初から口でよかったんですのよ。'
 else if(zone==='pot')quote='鉢が手狭ですわ。あなたのせいで。'
 else if(zone==='air')quote='机に根を張られたのは初めてですわ。'
 else if(zone==='L'||zone==='R')quote='耳元で全員、同じこと言ってる。'
 else if(n>=9)quote='お一人でいらっしゃいましたよね？'
 else quote=g.hair===1?'髪のところで止めてほしかった。':'あの、髪はいつ生えますの？'
 const ending=perfect?'教祖に水をやっただけ。':'教祖を怒らせた。'
 const headline=n===0?person+'は、'+ending:g.spec.name+'が'+n+'人咲いた。'
 const summary=perfect?'開花数 0人　給水成功率 100%　口元に'+sip+'mL。'
   :angry?'開花数 '+n+'人　目に'+Math.max(1,Math.round(g.wet.eye*364))+'mL　口元に'+sip+'mL。'
   :where+'に'+sec+'秒。給水'+ml+'mLのうち口に届いたのは'+sip+'mL。'
 return {n,where,sec,quote,ml,sip,perfect,angry,ending,person,headline,summary,
   text:headline+'\n「'+quote+'」\n'+summary+'\n#教祖に水をやるだけ'}
}
