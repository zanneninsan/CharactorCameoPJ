// Times in seconds. s=+1 is her left eye, on the right of the screen.
import {clamp,angryResult,hairResult} from './grow.js'
import {faceArea,facePose,faceResult} from './reactions.js'
const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
const range=(x,a,b)=>ease((x-a)/(b-a))
const pulse=(x,a,b,c,d)=>range(x,a,b)*(1-range(x,c,d))
const follow=(a,b,dt,lag)=>a+(b-a)*(-Math.expm1(-dt/lag))
const strength={eye:1,top:1,back:1,brow:1,cheek:1,L:.78,R:.78,mouth:.07,pot:0,air:0}
const sideOf=p=>p?.z==='L'?-1:p?.z==='R'?1:Math.abs(p?.x||0)>.20?Math.sign(p.x):0

export function portrait(g){
 const f=g.wet
 if(g.sprout){
   if(g.sprout.kind==='lily')return {x:.77,y:.26,roll:.064,yaw:.104,mood:{Joy:.91},smile:.35}
   if(g.sprout.kind==='curse')return {x:.76,y:.28,upper:-.86,brow:.73,roll:.12,mood:{Surprised:1}}
   return {x:.61,y:.28,upper:.25,tilt:.4,roll:-.06,mood:{Doubt:.65,Angry:.34},lips:{A:.55,Angry:.4}}
 }
 if(angryResult(g))return {x:0,y:.09,upper:.23,lower:.19,tilt:.85,pitch:.048,mood:{Angry:1}}
 if(hairResult(g))return g.hair===1?{x:0,y:.25,brow:.31,roll:-.03,smile:.42,mood:{Delight:.82,Bashful:.18}}:
   {x:0,y:.75,brow:.43,roll:.035,mood:{Doubt:.63,Surprised:.37}}
 if(faceResult(g)||faceArea(g.splash?.z))return facePose(g,true)
 if(g.stop)return {x:0,y:0,upper:.56,L:{brow:.75},R:{brow:-.35},roll:.047,mood:{Doubt:.95}}
 if((f.top||0)+(f.side||0)>1.4)return {x:0,y:0,upper:.39,brow:-.42,tilt:.44,roll:-.034,mood:{Angry:1}}
 if((f.mouth||0)>g.active*.45)return {smile:1,brow:.27,tilt:-.25,roll:.078,mood:{Joy:1}}
 if(f.L||f.R){
   const screenLeft=(f.L||0)>(f.R||0)
   return {wink:screenLeft?'R':'L',brow:.34,roll:screenLeft?-.073:.073,mood:{Fun:.85}}
 }
 if(f.pot||f.air)return {x:.08,y:-.39,upper:.16,roll:.036,mood:{Sorrow:.92}}
 return {x:.48,y:.5,upper:-.69,brow:.63,roll:-.06,mood:{Surprised:1}}
}
// Keep a short tap visible. A long pour alternates receiving and swallowing;
// after release the lips meet before the grateful smile.
function taste(o,age,off,still){
 const receive=range(age,0,.16)*(1-range(off,.01,.20))
 const cycle=age%1.26
 const swallow=pulse(cycle,.66,.86,.96,1.20)
 const round=pulse(cycle,.45,.71,1.08,1.26)
 const last=pulse(off,0,.17,.24,.47)
 const gulp=Math.max(swallow*receive,last)
 const relish=pulse(off,.20,.44,.87,1.26)
 const easeOut=range(age,0,.27)*(1-range(off,.9,1.56))
 const wide=receive*(1-swallow)
 const grin=pulse(off,.29,.5,.79,1.08)
 const bashful=pulse(off,.82,1.08,1.24,1.62)
 // A rounded opening with a visible tongue. Reduce the broad vowel before closing.
 o.lips={A:wide*(1-round)*.55,O:wide*(.45+.16*round),U:wide*round*.39,
         Delight:grin,Bashful:bashful*(1-grin)}
 o.mood={Delight:.44*receive+.35*grin,Joy:.43*gulp+.52*relish*(1-last),Bashful:.62*bashful*(1-relish)}
 o.flush=.46*easeOut+.18*gulp+.24*relish+.17*bashful
 o.sip=wide
 o.smile=clamp(.38*range(age,.065,.34)*(1-range(off,.25,.54))+.56*gulp+.93*relish)
 o.lower=.22*easeOut
 o.x*=1-.66*easeOut;o.y*=1-.56*easeOut
 o.yaw*=1-.64*easeOut
 if(!still){
   o.pitch+=-.105*receive+.056*gulp-.028*relish
   o.roll+=.036*easeOut+.032*relish
 }
}
export function performer(){
 let prev=-1,eyesX=0,eyesY=0,headX=0,headY=0,fixX=0,fixY=0
 let impact=-30,dry=-30,lastWet=-30,guard=0,hitSide=0
 let sip=-30,lastSip=-30,wasDrinking=false,wasWet=false,lastPress=0,lastKind='',lastSide=0
 let nextBlink=2.75,blink=-20,cycle=0,lastMove=0,lastX=0,lastY=0
 let introAge=0
 let eyeHit=-30,lastEye=-30
 return (t,g,pour,spout,still=false)=>{
   const dt=g?(prev<0?1:clamp(t-prev,0,.18)):(prev<0?0:clamp(t-prev,0,.065))
   if(prev<0){nextBlink=t+2.7;lastMove=t}
   prev=t
   const p=g?.splash,z=p?.z,side=sideOf(p),power=strength[z]||0
   const press=g&&g.presses!==lastPress
   const changed=side!==lastSide||z!==lastKind
   const responding=faceArea(z)
   const wet=!!(!responding&&power>.5&&(pour||press)),drink=!!(z==='mouth'&&(pour||press))
   if(press)lastPress=g.presses
   if(wet&&z==='eye'){
     if(press||!wasWet||lastKind!=='eye')eyeHit=t
     lastEye=t
   }else if(pour||press)lastEye=-30
   if(wet&&(press||!wasWet||(changed&&(z==='eye'||lastKind==='eye'||(t-impact>.36&&side!==hitSide))))){
     impact=t;hitSide=side;guard=power
   }
   if(wet)lastWet=t
   if(!wet&&wasWet)dry=t
   if(drink){
     if(!wasDrinking)sip=t
     lastSip=Math.max(t,sip+.34)
   }else if(pour||press)lastSip=-30
   wasDrinking=drink;wasWet=wet;lastKind=z;lastSide=side
   // In play, react to a new target immediately. On the title screen the can
   // bobs on its own, so use a separate clock and start by facing the viewer.
   if(g&&Math.abs(spout.x-lastX)+Math.abs(spout.y-lastY)>.024){
     lastX=spout.x;lastY=spout.y;lastMove=t
   }
   if(!g&&!still)introAge+=dt
   const gap=t-lastMove
   const eyeContact=g?pulse(gap,1.28,1.46,2.16,2.33)*(pour?0:.92)
                     :1-.82*pulse(introAge%8.2,1.15,2.32,3.38,4.58)
   const reproach=g?.stop?pulse(t-impact,.4,.62,1.55,1.81):0
   const meet=Math.max(eyeContact,reproach)
   const growth=z==='sprout'?g.clock-g.sprout.born:0
   const notice=range(growth,.08,.61)*(1-.87*range(growth,3.3,3.88))
   const retort=pulse(growth,3.32,3.87,5.48,6)
   const x=Math.tanh(spout.x*1.22)*(1-meet)*(1-notice)*(1-retort)+.82*notice
   const y=Math.tanh((spout.y-1.8)*.86)*(1-meet)*(1-notice)*(1-retort)+(-.58+1.08*range(growth,.35,1.56))*notice
   fixX=follow(fixX,x,dt,g ? .046 : .14);fixY=follow(fixY,y,dt,g ? .042 : .14)
   eyesX=follow(eyesX,fixX,dt,g ? .041 : .095);eyesY=follow(eyesY,fixY,dt,g ? .052 : .095)
   headX=follow(headX,eyesX,dt,.209);headY=follow(headY,eyesY,dt,.235)
   const age=t-impact,after=t-dry
   const recoil=pulse(age,.028,.133,.168,.46)*guard
   const jump=pulse(age,0,.038,.056,.096)
   const surprise=pulse(age,.19,.32,.39,.68)
   // Release the shared squint from its current value, including on a quick tap.
   const hold=range(lastWet-impact,.18,.41)*(wet?1:1-range(after,.035,.49))
   const dripping=wet?0:pulse(after,0,.12,.19,.92)*guard
   const wary=wet?0:pulse(after,.55,.77,1.35,1.69)*guard
   const tasting=t-lastSip<1.62
   const glaring=t-lastEye<2.1
   const response=responding?facePose(g):null
   if(t>=nextBlink&&age>.74&&after>.55&&!wet&&!tasting&&!glaring&&!response){
     blink=t;nextBlink=t+[3.32,2.71,4.1,3.66][cycle++%4]
   }
   // Stretch only the title blink for inspection. Gaze and blink onset times stay at 1x.
   const natural=pulse((t-blink)/(g?1:8),0,.075,.118,.236)
   const shelter=Math.max(recoil,hold*guard)
   const o={x:eyesX*(1-.78*wary)*(1-.34*shelter),y:eyesY*(1-.9*wary)*(1-.85*shelter)-.16*shelter,focus:.035*(1-Math.abs(eyesX)),
     yaw:headX*.09,pitch:-headY*.042+.091*recoil,roll:hitSide*.091*recoil-.035*wary,
     sparkX:(eyesX-fixX)*.58,sparkY:(eyesY-fixY)*.47,sparkSize:.38*surprise,
     impact:recoil,age}
   const strike=pulse(age,.026,.093,.19,.40)
   const frown=wet?range(age,.46,1.6):wary
   o.blink=clamp(Math.max(natural,strike,.42*hold*guard))
   o.upper=clamp(-.80*jump-.37*surprise+.17*hold*guard+.26*wary+.14*dripping,-1,1)
   o.lower=clamp(.18*hold*guard+.16*dripping)
   o.smile=0
   o.tilt=clamp(.42*frown+.22*recoil,-1,1)
   const brow=.67*jump+.4*surprise-.39*recoil-.36*frown
   o.L={brow:clamp(brow+.85*wary,-1,1)}
   o.R={brow:clamp(brow-.272*wary,-1,1)}
   if(glaring){
     // Shut both eyes even for a one-frame tap, then look directly at the player.
     const hit=t-eyeHit,off=t-lastEye
     const shut=range(hit,.008,.064)*(1-range(off,.20,.52))
     const anger=range(hit,.06,.20)*(1-range(off,1.52,2.1))
     const yell=pulse(hit,.036,.112,.29,.49)
     o.glare=true
     o.blink=Math.max(shut,natural);o.upper=.23*anger;o.lower=.19*anger
     o.x*=1-anger;o.y=o.y*(1-anger)+.09*anger
     o.yaw*=1-anger;o.pitch+=.048*anger
     o.mood={Angry:anger}
     o.lips={O:.82*yell,Angry:anger*(1-yell)}
   }else if(tasting){
     o.upper=0;o.blink=0;o.tilt=0
     taste(o,t-sip,t-lastSip,still)
   }else if(!g){
     o.mood={Fun:.32*(1-eyeContact)}
   }else if(response){
     const mix=range(g.clock-g.face.at,1.43,1.85)
     response.x+=eyesX*mix;response.y+=eyesY*mix
     response.yaw+=headX*.09*mix;response.pitch-=headY*.042*mix
     Object.assign(o,response)
     o.L=o.R=undefined
   }else if(growth){
     const reveal=range(growth,1.31,2.02)
     const surprise=range(growth,2.47,3.35)
     o.roll+=.065*notice
     if(g.sprout.kind==='lily'){
       o.mood={Joy:.84*reveal}
       o.smile=.64*pulse(growth,2.08,2.52,3.46,4.15)
     }else if(g.sprout.kind==='curse'){
       o.mood={Doubt:reveal*(1-surprise),Surprised:surprise}
       o.upper=-.83*surprise
       o.roll+=.09*range(growth,3.19,3.4)
     }else{
       o.mood={Fun:reveal*(1-surprise),Doubt:surprise}
       o.lips={Fun:reveal*(1-surprise),A:.6*retort,Angry:.4*surprise}
       o.blink=Math.max(o.blink,pulse(growth,3.13,3.21,3.4,3.58))
       o.upper=.44*surprise
     }
   }else if(wet||age<.73||wary>0||dripping>0){
     const startled=pulse(age,.015,.10,.28,.55)
     const upset=range(age,.38,1.3)*(wet?1:1-range(after,0,.54))
     o.mood={Surprised:startled,Angry:upset,Doubt:.96*wary}
   }else if((z==='air'||z==='pot')&&pour){
     o.mood={Sorrow:.82*range(g.since,.15,.85)}
   }
   if(still){o.yaw=o.pitch=o.roll=o.impact=0}
   return o
 }
}
