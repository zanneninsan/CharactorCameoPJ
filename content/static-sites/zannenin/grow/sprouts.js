import * as T from './assets/three.js'
import {group,orb,shape,mat,solid,watering} from './pots.js'
import {clamp} from './grow.js'
import {cursed} from './curse.js'

const {PI:pi,sin,cos}=Math
const vec=(...p)=>new T.Vector3(...p)
const curve=points=>new T.CatmullRomCurve3(points.map(p=>vec(...p)))
const ease=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const filament=(p,m,pts,r)=>shape(p,new T.TubeGeometry(curve(pts),16,r,6),m)
const leaf=mat(0x53893a),light=mat(0x99bf47),stem=mat(0x528042)
const root=mat(0x3c1427),pitch=solid(0x10070e),wine=mat(0x8f0a24),ivory=mat(0xffeac2)
const pollen=mat(0xed8027),dew=solid(0xfffbd3)
const bladeMaterial=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:25,specular:0x282122})

// Cupped petal with a central rib, a ruffled edge and a curled tip. Orient
// each blade separately so the opening reads in profile as well as head-on.
function blade(length,width,bend,palette,ragged=false){
 const pos=[],colors=[],index=[],n=24,m=10
 const [base,mid,edge,vein]=palette.map(x=>new T.Color(x))
 for(let i=0;i<=n;i++){
   const u=i/n,lip=ease(u,.58,1)
   for(let j=0;j<=m;j++){
     const v=2*j/m-1,w=Math.abs(v)
     const teeth=ragged?1+.23*sin(39*u+v)*w*w:1+.042*sin(15*u+v)
     const x=v*width*(.012+sin(pi*u)**.72)*teeth
     const y=length*(u-.09*lip*lip-.04*w*w*sin(pi*u))
     const z=length*(.078*sin(2*pi*u)-bend*lip*lip)
       +width*(.42*v*v+.11*(1-w)**6+.11*w*sin(17*u+v*2))*sin(pi*u)
     pos.push(x,y,z)
     const color=base.clone().lerp(mid,ease(u,.06,.55))
     color.lerp(edge,Math.max(.84*w**5,.64*lip)).lerp(vein,(1-w)**5*(1-.8*u))
     colors.push(color.r,color.g,color.b)
     const a=i*(m+1)+j
     if(j<m&&i<n)index.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1)
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(index);geo.computeVertexNormals()
 return geo
}
function whorl(base,geometry,n,offset=0){
 return Array.from({length:n},(_,i)=>{
   const socket=group(base)
   socket.rotation.z=2*pi*i/n+offset
   return shape(socket,geometry,bladeMaterial)
 })
}
function lily(base){
 const inner=blade(.70,.177,.33,[0xb2cd48,0xfffbf0,0xf7a3bd,0xffffcf])
 const outer=blade(.72,.14,.29,[0x9bbe57,0xfff1ee,0xe98aaa,0xffedc7])
 const petals=[...whorl(base,outer,3,pi/3),...whorl(base,inner,3)]
 const fleck=mat(0xb64b46)
 for(const p of petals){
   const surface=p.geometry.attributes.position
   for(let k=0;k<7;k++){
     const i=(3+k)*11+5+(k%2?1:-1)*(1+k%3)
     orb(p,fleck,surface.getX(i),surface.getY(i),surface.getZ(i)+.002,.008,.012,.008)
   }
 }
 const heart=group(base)
 orb(heart,light,0,0,0,.119,.119,.09)
 for(let i=0;i<6;i++){
   const ray=group(heart)
   ray.rotation.z=pi/6+i*pi/3
   const r=i%2?.21:.157
   filament(ray,ivory,[[0,0,0],[0,.044,.18],[0,r,.34]],.012)
   orb(ray,pollen,0,r,.34,.064,.026,.032).rotation.z=i%2?.26:-.26
 }
 filament(heart,light,[[0,0,0],[0,-.046,.31],[0,-.024,.46]],.016)
 for(let i=0;i<3;i++)orb(heart,light,.023*sin(i*2*pi/3),-.024+.023*cos(i*2*pi/3),.46,.029)
 const shoot=group(base,0,-.085,-.22)
 filament(shoot,stem,[[0,0,0],[.32,.15,-.12],[.42,.52,0]],.022)
 const bud=group(shoot,.42,.52)
 bud.rotation.z=-.38
 orb(bud,light,0,.02,0,.068,.094,.067)
 orb(bud,mat(0xffdfdf),0,.178,0,.093,.214,.084)
 for(const p of whorl(bud,blade(.32,.04,.15,[0x76a546,0xc4cd66,0xffe9c2,0xccd977]),4))
   p.rotation.x=.27
 const glints=Array.from({length:10},()=>shape(base,new T.OctahedronGeometry(1),dew))
 return (age,t)=>{
   petals.forEach((p,i)=>{
     const delay=(i%3)*.10+(i>=3?.19:0)
     p.rotation.x=1.39-(1.27-(i>=3?.28:0))*ease(age,1+delay,1.89+delay)+.027*sin(2*t+i)
     p.rotation.y=.14*sin(i*7+.7)
     p.scale.x=.33+.67*ease(age,1,1.93)
   })
   heart.scale.setScalar(.01+.99*ease(age,1.45,2.31))
   shoot.scale.setScalar(.01+.99*ease(age,1.67,2.57))
   glints.forEach((p,i)=>{
     const a=i*2.4,r=.48+.2*sin(i*52+t*.7)
     p.position.set(r*cos(a),r*sin(a)+.092*sin(t+i),.37)
     const s=(.011+.019*(.5+.5*sin(3*t+i*5)))*ease(age,1.8,2.3)
     p.scale.set(s,s*2.35,s)
   })
 }
}

// A new gardener. Its little stream is entirely decorative, never player water.
function deputy(base,pot){
 const ruff=whorl(base,blade(.51,.147,.3,[0xf59822,0xffce2a,0xe96b15,0xffec56]),10)
 const cat=group(base,0,-.12,.06)
 const fur=mat(0xfff4de),ginger=mat(0xda672c),coal=mat(0x423038),pink=mat(0xf98488)
 const tail=group(cat,.18,.056,-.1)
 filament(tail,ginger,[[0,0,0],[.31,.09,0],[.39,.366,0],[.31,.43,0]],.066)
 orb(tail,fur,.31,.43,0,.069)
 orb(cat,fur,0,.23,0,.269,.347,.236)
 orb(cat,wine,0,.366,0,.272,.065,.245)
 orb(cat,mat(0xffbd19,70),0,.335,.25,.072)
 const head=group(cat,0,.647,0)
 orb(head,fur,0,0,0,.393,.319,.314)
 const ear=new T.ConeGeometry(.185,.32,4)
 for(const s of [-1,1]){
   const side=s===1?ginger:coal
   const p=group(head,s*.245,.301,.069)
   p.rotation.z=-s*.23
   shape(p,ear,side).rotation.y=pi/4
   shape(p,ear,pink,0,.002,.064).scale.set(.61,.64,.63)
   orb(head,side,s*.21,.172,.123,.144,.124,.127).rotation.z=-s*.36
   orb(head,pitch,s*.149,.004,.288,.047,.059,.025)
   orb(head,dew,s*.149-.012,.029,.309,.015)
   orb(head,pink,s*.247,-.063,.236,.054,.026,.023)
   for(let i=0;i<2;i++){
     filament(head,coal,[[s*.247,-.04-i*.044,.256],[s*.35,-.02-i*.073,.224],[s*.452,-.005-i*.106,.19]],.006)
   }
   filament(head,coal,[[0,-.077,.31],[s*.047,-.105,.3],[s*.09,-.074,.299]],.009)
 }
 orb(head,pink,0,-.062,.316,.028,.021,.017)
 const paws=group(cat,-.109,.253,.29)
 const can=watering(paws)
 can.scale.setScalar(.322);can.position.set(-.517,.007,0)
 for(const s of [-1,1])orb(paws,fur,s*.151,.071,.118,.094,.086,.08)
 const drop=mat(0x5ecbf7,58)
 const stream=Array.from({length:16},(_,i)=>orb(base,i%5?drop:dew,0,0,0,.021,.048,.023))
 const start=vec(),end=vec()
 return (age,t)=>{
   const arrive=ease(age,1.34,2.08)
   ruff.forEach((p,i)=>p.rotation.x=1.49-ease(age,1,1.7)*(.90+.19*cos(i*3)))
   cat.scale.setScalar(.01+arrive*(1+.12*sin(11*age)*(1-ease(age,2.06,2.45))))
   cat.position.y=-.11+.023*sin(3*t)
   head.rotation.z=.108*sin(t*1.57)+.14
   tail.rotation.z=.36*sin(3*t)
   paws.rotation.z=-.32+.82*ease(age,2.44,2.93)+.04*sin(3*t)
   base.worldToLocal(can.localToWorld(start.set(0,0,0)))
   // Lock the destination to the temple, independent of swaying and pot yaw.
   base.worldToLocal(pot.localToWorld(end.set(.463,2.468,.302)))
   stream.forEach((d,i)=>{
     const u=(1.82*t+i*.381966)%1
     d.visible=u<clamp((age-2.75)*2.2)
     d.position.lerpVectors(start,end,u)
     d.position.y+=.47*u*(1-u)
     d.position.x+=.039*sin(3*i)
     d.rotation.z=-Math.atan2(end.x-start.x,end.y-start.y+.47*(1-2*u))
   })
 }
}

function build(pot,seed,kind){
 const dark=kind==='curse',g=group(pot,seed.position.x,seed.position.y+.133,seed.position.z)
 // Hold the mature flower at the same place on the result card even
 // when the seedling is moved to clear the hair.
 const dx=.54-seed.position.x
 const vine=curve([[0,0,0],[.125+.5*dx,.221,.02],[.482+dx,.41,-.013],[.714+dx,.85,-.056],[.68+dx,1.265,-.14],[.795+dx,kind==='deputy'?1.86:1.61,-.068]])
 const stalk=shape(g,new T.TubeGeometry(vine,64,.038,8),dark?root:stem)
 const color=dark?[0x2f201c,0x360f24,0xb52439,0x8c1325]:[0x357438,0x78ac38,0xb4d659,0xcfe174]
 const spear=blade(.476,.101,.29,color,dark)
 const leaves=[.157,.253,.345,.462].map((u,i)=>{
   const p=shape(g,spear,bladeMaterial)
   p.position.copy(vine.getPointAt(u))
   p.rotation.set(.08,(i%3-1)*.67,[.65,-1.2,.94,-1.02][i],'YXZ')
   return {p,u}
 })
 const head=group(g)
 const pose=({lily,curse:cursed,deputy})[kind](head,pot)
 return {g,update(age,t,aim,still){
   const f=.001+.999*ease(age,0,1.43)
   stalk.geometry.setDrawRange(0,Math.ceil(f*64)*8*6)
   for(const {p,u} of leaves)p.scale.setScalar(.001+ease(f,u-.018,u+.16)*(u<.16?.63:.9))
   vine.getPointAt(f,head.position)
   head.rotation.set(-.3+.039*sin(t*1.17),-.14+.078*sin(t),.10*(1-f)+.054*sin(1.64*t))
   head.scale.setScalar(.007+.993*ease(age,.19,1.82))
   pose(age,t,aim,still)
 }}
}

export function nursery(pot,seed,flat){
 const builds=new Map(),v=vec()
 let active
 // Project both leaves into the same camera plane as the watering reticle.
 // A small touch margin follows the rotating leaves and narrows edge-on.
 function hit(x,y,occluded){
   for(const s of [-1,1]){
     flat.worldToLocal(seed.localToWorld(v.set(.13*s,.22,0)))
     if(((x-v.x)/.149)**2+((y-v.y)/.101)**2<=1&&!occluded(v.z))return true
   }
   return false
 }
 function pose(game,still,aim){
   const sprout=game?.sprout
   if(!sprout){
     if(active)active.g.visible=false
     active=null;seed.scale.setScalar(.7)
     return
   }
   const {kind,born}=sprout
   if(!builds.has(kind))builds.set(kind,build(pot,seed,kind))
   const next=builds.get(kind)
   if(active&&active!==next)active.g.visible=false
   active=next;active.g.visible=true
   const age=still?5:game.clock-born
   seed.scale.setScalar(.7+.076*ease(age,0,.16)+.15*sin(age*17)*Math.exp(-4*age))
   active.update(age,still ? .33 : age,aim,still)
 }
 return {hit,pose}
}
