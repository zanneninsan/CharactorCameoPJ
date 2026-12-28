// Draw once per contact or held beat. No random choices in animation or portraits.
export const faceArea=z=>z==='cheek'||z==='brow'||z==='nose'
const routes={
 cheek:{tickle:34,giggle:24,shy:17,tears:10,chill:7,suspicion:6,sneeze:2},
 brow:{chill:33,suspicion:27,tears:14,shy:10,tickle:8,giggle:5,sneeze:3},
 nose:{sneeze:45,chill:16,suspicion:13,shy:9,tears:8,giggle:5,tickle:4}
}
export function pickReaction(z,last,prior,random){
 const entries=Object.entries(routes[z]).filter(([k])=>k!==last)
 const weight=([k,n])=>k===prior?n*.25:n
 let ticket=random()*entries.reduce((sum,e)=>sum+weight(e),0)
 for(const e of entries)if((ticket-=weight(e))<0)return e[0]
 return entries.at(-1)[0]
}
const takes={
 tickle:['くすぐった、ふふっ……！','そこ、弱いんですってば。','教祖の弱点を見つけた。','くすぐり'],
 giggle:['あははっ、待って、息っ……！','笑わせてどうするんですの。','教祖を笑い転げさせた。','大笑い'],
 shy:['……そんなに見ないでくださる？','頬が赤いのは、夕日のせいですわ。','教祖を照れさせた。','照れ顔'],
 tears:['……っ、泣いてませんわ。','これは……さっきのお水です。','教祖を泣かせた。','泣き顔'],
 chill:['ひゃっ、冷たっ！','……いま、変な声出た？','教祖の素を引き出した。','びっくり'],
 suspicion:['……わざと、ですわね？','そのじょうろ、置きましょうか。','教祖に疑われた。','疑いの目'],
 sneeze:['へっ……へくちっ！','鼻から飲めると思った？','教祖にくしゃみをさせた。','くしゃみ']
}
export const take=g=>takes[g.face.kind]
export function splashFace(g,z,p,dt,fresh,random){
 const x=p.base?.x??p.x
 const side=x<-.1?-1:x>.1?1:0
 const previous=g.face
 const start=g.clock-dt
 const across=side&&previous?.side&&side!==previous.side&&start-previous.at>.25
 function next(at){
   const kind=pickReaction(z,g.face?.kind,g.face?.last,random)
   g.seen.add(kind)
   g.face={kind,last:g.face?.kind,z,at,side,count:(g.face?.count||0)+1}
 }
 if(fresh||!previous||previous.z!==z||across)next(start)
 while(g.clock-g.face.at>=1.85)next(g.face.at+1.85)
}
export const faceResult=g=>!!g.face&&!g.seeds.length&&!g.sprout&&!g.wet.eye

const rise=(t,a,b)=>{
 const x=Math.min(1,Math.max(0,(t-a)/(b-a)))
 return x*x*(3-2*x)
}
const beat=(t,a,b,c,d)=>rise(t,a,b)*(1-rise(t,c,d))
const peaks={tickle:.42,giggle:.65,tears:1.12,shy:.85,chill:.44,suspicion:.93,sneeze:.58}
// All lid channels are shared. Direction only affects head movement and gaze.
export function facePose(g,frozen=false){
 const {kind,side,at}=g.face
 const t=frozen?peaks[kind]:g.clock-at
 if(!frozen&&t>=1.85)return null
 const v=beat(t,0,.13,1.43,1.85)
 const recoil=beat(t,0,.10,.145,.32)
 const settle=rise(t,.23,.62)
 const s=side||1
 const o={x:0,y:0,yaw:0,roll:.056*s*recoil,pitch:.08*recoil,upper:0,lower:0,
   blink:beat(t,0,.062,.113,.239),smile:0,tilt:0,mood:{},flush:.1*v}
 const nod=Math.sin(t*19)
 switch(kind){
 case 'tickle':{
   const squint=beat(t,.12,.29,.52,.78)+.68*beat(t,.84,.98,1.1,1.31)
   // Pull the lips wide on the intake, then let the laugh open for the photo.
   const grin=beat(t,.12,.23,.28,.42)+.72*beat(t,.84,.95,1.03,1.22)
   o.mood={Delight:.42*v,Fun:.58*v};o.smile=.74*squint;o.flush=.45*v
   o.lips={Delight:.46*v*(1-grin),Fun:.38*v,A:.08*squint,I:.46*v*grin}
   o.roll+=s*(.113+.023*nod)*v;o.yaw=-s*.097*v;o.pitch+=.031*nod*v
   o.x=s*.59*v*(1-settle);o.y=-.21*v
   break
 }
 case 'giggle':
   o.mood={Joy:v};o.smile=.99*beat(t,.09,.32,1.18,1.53)
   o.lips={Joy:v*(.79+.11*nod),A:v*(.15-.05*nod)}
   o.pitch+=(-.083+.053*nod)*v;o.roll+=s*.115*v;o.flush=.78*v
   break
 case 'shy':
   o.mood={Bashful:v};o.flush=.98*v
   o.x=-s*.75*v*settle;o.y=-.52*v;o.upper=.27*v;o.lower=.12*v
   o.pitch+=.092*v;o.roll+=.074*s*v;o.yaw=-s*.112*v
   o.blink=Math.max(o.blink,beat(t,.37,.47,.54,.69))
   break
 case 'tears':{
   const sob=.5+.5*Math.sin(t*14)
   o.mood={Sorrow:v};o.lips={Sorrow:.88*v,O:.12*v*sob}
   o.tilt=-.66*v;o.lower=.18*v;o.upper=.15*v;o.y=.19*v
   o.roll+=s*.064*v;o.pitch+=(.066+.017*sob)*v
   o.flush=.38*v;o.tears=beat(t,.17,.49,1.48,1.8)
   o.tearTime=t
   break
 }
 case 'chill':
   o.mood={Surprised:v};o.lips={O:v*(1-.65*settle),Surprised:v*.65*settle}
   o.upper=-.91*v;o.y=.59*v*(1-settle);o.pitch-=.082*v
   o.roll+=.04*s*v;o.sparkSize=.43*v
   break
 case 'suspicion':{
   // A quick objection, then a silent sideways stare for the portrait.
   const protest=beat(t,.17,.28,.42,.67)
   o.mood={Doubt:v};o.upper=.49*v;o.lower=.09*v;o.tilt=.28*v
   o.lips={Doubt:v*(1-.58*protest),E:.58*v*protest}
   o.roll-=s*.106*v;o.yaw=.071*s*v;o.x=s*.65*v*(1-settle)
   break
 }
 case 'sneeze':{
   const inhale=beat(t,.07,.35,.43,.54),burst=beat(t,.42,.55,.62,.91)
   o.blink=Math.max(o.blink,beat(t,.37,.478,.72,.92))
   o.mood={Surprised:inhale,Sorrow:burst,Doubt:.73*beat(t,.83,1,1.4,1.76)}
   o.lips={O:.64*inhale,A:.93*burst,U:.33*beat(t,.82,1,1.18,1.5)}
   o.pitch+=-.14*inhale+.184*burst;o.roll+=s*.051*burst
   o.y=.45*inhale;o.flush=.34*v
   break
 }
 }
 return o
}
