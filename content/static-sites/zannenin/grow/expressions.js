import {drive} from './eyes.js'
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>x*x*(3-2*x)
function blend(m={}){
 const sum=Math.max(1,Object.values(m).reduce((a,b)=>a+b,0))
 return Object.fromEntries(Object.entries(m).map(([k,w])=>[k,w/sum]))
}

// FaceTest stores complete poses. A second full blink, vowel or expression would
// drive the vertices through one another. Keep separate tracks for each region.
export function expression(input={}){
 const mood=blend(input.mood),lips=input.lips?blend(input.lips):mood
 const eyes={},brows={},look={},fade={},spark={}
 const both=!input.wink
 for(const side of ['L','R']){
   const v=drive(input,side)
   const up=Math.max(0,input.upper||0),wide=Math.max(0,-(input.upper||0))
   // Fun and Doubt deliberately have unequal lids in the reference. Give both
   // eyes their average squint, leaving the individual brow poses intact.
   const narrow=clamp(.43*up+.1*(input.lower||0)+.12*(mood.Fun||0)+.16*(mood.Doubt||0))
   // The two lash silhouettes face in opposite directions. A protective
   // blink takes over from the laughing eye before the lash turns over.
   const smile=input.wink===side?0:v.j*(1-smooth(clamp((input.blink||0)/.74)))
   const blink=(v.b-smile)+(1-v.b)*narrow
   const free=Math.max(0,1-blink-smile)
   const base={Joy:smile,Blink:both?blink:0,['Blink_'+side]:both?0:blink}
   for(const k of ['Angry','Sorrow','Surprised','Delight','Bashful']){
     base[k]=free*(mood[k]||0)
   }
   base.Surprised=Math.max(base.Surprised,free*wide*.64)
   // LookLeft means the character's left, screen right. Do not rotate a second
   // time or project the shade onto a sphere. Its depth is authored per vertex.
   const gaze={LookLeft:Math.max(0,v.x),LookRight:Math.max(0,-v.x),
     LookUp:Math.max(0,v.y),LookDown:Math.max(0,-v.y)}
   eyes[side]={...base,...gaze}
   // Emotional iris targets include a baked gaze. Leave room for the spout.
   const strength=Math.max(Math.abs(v.x),Math.abs(v.y))
   look[side]={...eyes[side]}
   for(const k of ['Bashful','Sorrow','Surprised','Angry','Delight'])look[side][k]*=1-strength
   const b=blink+smile
   fade[side]=1-smooth(clamp((b-.68)/.29))
   brows[side]={...mood,'Brows up':Math.max(0,v.brow),'Brows down':Math.max(0,-v.brow)}
   if(!mood.Angry&&!mood.Sorrow)brows[side][v.tilt>0?'Angry':'Sorrow']=Math.abs(v.tilt)*.38
   spark[side]=[v.sparkX,-v.sparkY,v.size,clamp((Math.abs(v.sparkX)+Math.abs(v.sparkY)+Math.abs(v.size-1)*80)/2)]
 }
 // Blink includes the socket correction on the head. Single-eye keys must
 // also move that skin. Both sides of the V13 mouth's 97-vertex seam
 // must follow the same jaw track, including when sipping with happy eyes.
 const head={...lips,Blink:eyes.L.Blink,Blink_L:eyes.L.Blink_L,Blink_R:eyes.R.Blink_R}
 return {mood,lips,head,eyes,brows,look,fade,spark,flush:input.flush}
}
export function channel(name,pose){
 if(name==='mouth'||name.startsWith('Mouth | '))return pose.lips
 if(name==='head'||name.endsWith('_head'))return pose.head
 const side=name.at(-1)
 if(name.startsWith('Brow.'))return pose.brows[side]
 if(/^(Iris|Limbus|Globe)\./.test(name))return pose.look[side]
 return pose.eyes[side]||pose.mood
}
