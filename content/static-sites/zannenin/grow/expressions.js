import {drive} from './eyes.js'
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>x*x*(3-2*x)
const eyeMoods=['Angry','Sorrow','Surprised','Delight','Bashful','Fun','Doubt']
function blend(m={}){
 const sum=Math.max(1,Object.values(m).reduce((a,b)=>a+b,0))
 return Object.fromEntries(Object.entries(m).map(([k,w])=>[k,w/sum]))
}

// FaceTest stores complete poses. A second full blink, vowel or expression would
// drive the vertices through one another. Keep separate tracks for each region.
export function expression(input={}){
 const mood=blend(input.mood),lips=input.lips?blend(input.lips):mood
 const eyes={},brows={},look={},upperLids={},fade={},spark={}
 const both=!input.wink
 for(const side of ['L','R']){
   const v=drive(input,side)
   const up=Math.max(0,input.upper||0),wide=Math.max(0,-(input.upper||0))
   // At steep downward gaze the Doubt lash crosses the iris. Hand off
   // its squint to the socket-corrected blink instead of stacking both.
   const down=smooth(clamp(-v.y/.85))
   const narrow=clamp(.43*up+.1*(input.lower||0)+.16*down*(mood.Doubt||0))
   // The two lash silhouettes face in opposite directions. A protective
   // blink takes over from the laughing eye before the lash turns over.
   const smile=input.wink===side?0:v.j*(1-smooth(clamp((input.blink||0)/.74)))
   const blink=(v.b-smile)+(1-v.b)*narrow
   const free=Math.max(0,1-blink-smile)
   const base={Joy:smile,Blink:both?blink:0,['Blink_'+side]:both?0:blink}
   for(const k of eyeMoods){
     base[k]=free*(mood[k]||0)
   }
   base.Doubt*=1-down
   base.Surprised=Math.max(base.Surprised,free*wide*.64)
   // LookLeft means the character's left, screen right. Do not rotate a second
   // time or project the shade onto a sphere. Its depth is authored per vertex.
   const gaze={LookLeft:Math.max(0,v.x),LookRight:Math.max(0,-v.x),
     LookUp:Math.max(0,v.y),LookDown:Math.max(0,-v.y)}
   eyes[side]={...base,...gaze}
   // V15 has a larger upper-lash excursion on the character's right.
   // Match its vertical travel to the left (Fun 2.68/11.93, Doubt 15/18.13).
   // Lower lids already match. Keep both brows and the eyeballs independent.
   upperLids[side]=side==='R'
     ?{...eyes[side],Fun:base.Fun*.225,Doubt:base.Doubt*.827}
     :eyes[side]
   // Emotional iris targets include a baked gaze. Leave room for the spout.
   const strength=Math.max(Math.abs(v.x),Math.abs(v.y))
   look[side]={...eyes[side]}
   for(const k of eyeMoods)look[side][k]*=1-strength
   // The authored crease converges to one line by itself on a blink.
   // Keep it visible, easing contrast only over the raised laughing lashes.
   fade[side]=1-.18*smooth(smile)
   brows[side]={...mood,'Brows up':Math.max(0,v.brow),'Brows down':Math.max(0,-v.brow)}
   if(!mood.Angry&&!mood.Sorrow)brows[side][v.tilt>0?'Angry':'Sorrow']=Math.abs(v.tilt)*.38
   spark[side]=[v.sparkX,-v.sparkY,v.size,clamp((Math.abs(v.sparkX)+Math.abs(v.sparkY)+Math.abs(v.size-1)*80)/2)]
 }
 // On the head only, V16 Joy includes the mouth and 1.25 times the
 // Blink socket motion. Cancel the mouth's share and follow each eyelid.
 // Signed weights are intentional when drinking, winking or blinking.
 const socket=side=>eyes[side]['Blink_'+side]+1.25*(eyes[side].Joy-(lips.Joy||0))
 const head={...lips,Blink:eyes.L.Blink,Blink_L:socket('L'),Blink_R:socket('R')}
 return {mood,lips,head,eyes,upperLids,brows,look,fade,spark,flush:input.flush}
}
export function channel(name,pose){
 if(name==='mouth'||name.startsWith('Mouth | '))return pose.lips
 if(name==='head'||name.endsWith('_head'))return pose.head
 const side=name.at(-1)
 if(name.startsWith('Brow.'))return pose.brows[side]
 if(/^(Crease|UpperLid|Eyeliner|RolledLash|Shade)\./.test(name))return pose.upperLids[side]
 if(/^(Iris|Limbus|Globe)\./.test(name))return pose.look[side]
 return pose.eyes[side]||pose.mood
}
