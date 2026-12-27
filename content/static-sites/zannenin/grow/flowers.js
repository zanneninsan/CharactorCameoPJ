import * as T from './assets/three.js'
import {rng,clamp,flightAge,FLIGHT_TIME} from './grow.js'
import {mat,group,shape,orb,solid} from './pots.js'

export function badge(spec,photo){
 const c=document.createElement('canvas');c.width=c.height=384
 const g=c.getContext('2d')
 g.fillStyle='#fffae4';g.fillRect(0,0,384,384)
 if(photo){
   const s=Math.min(photo.width,photo.height)
   g.drawImage(photo,(photo.width-s)/2,(photo.height-s)/2,s,s,0,0,384,384)
 }else{
   const h=spec.hue
   g.fillStyle='hsl('+h+' 46% 24%)';g.textAlign='center';g.textBaseline='middle'
   g.font='1000 229px Meiryo, sans-serif'
   const size=Math.floor(229*Math.min(1,300/g.measureText(spec.mark).width))
   g.font='1000 '+size+'px Meiryo, sans-serif'
   g.fillText(spec.mark,192,207,305)
   g.strokeStyle='hsl('+h+' 72% 66%)';g.lineWidth=8;g.beginPath();g.arc(192,192,174,0,7);g.stroke()
 }
 return c
}
export function photoHue(photo){
 if(!photo)return
 const c=document.createElement('canvas');c.width=c.height=24
 const g=c.getContext('2d')
 g.drawImage(photo,0,0,24,24)
 const d=g.getImageData(0,0,24,24).data, bins=Array(18).fill(0)
 for(let i=0;i<d.length;i+=4){
   const r=d[i],b=d[i+2],v=d[i+1],m=Math.max(r,b,v),s=m-Math.min(r,b,v)
   if(s<30||d[i+3]<100)continue
   let h=m===r?(v-b)/s:m===v?(b-r)/s+2:(r-v)/s+4
   bins[Math.round((h+6)*3)%18]+=s
 }
 if(Math.max(...bins)>0)return bins.indexOf(Math.max(...bins))*20
}
const disk=new T.CircleGeometry(1,48)
const petalGeo=new T.SphereGeometry(1,14,10)
const unit=new T.Object3D()
function pack(p,rng,spec,used){
 const sign=Math.abs(p.x)>.085?Math.sign(p.x):rng()>.5?1:-1
 const crown=p.z==='top'
 const side=['L','R','side'].includes(p.z)
 const baseY=crown?3.28:side?1.9:1.09
 const baseX=crown?p.x*1.46:sign*(side?1.02:1.18)
 const desiredX=baseX+spec.tilt*.38+.14*Math.sin(p.angle)+p.flow*.12
 const desiredY=baseY+rng()*.42
 let best=Infinity,out
 const size=!p.i?.50:p.i<4?.39+rng()*.066:.265+rng()*.10
 // Pick a nearby gap, keeping eyes, soil and neighbouring portraits legible.
 for(let i=0;i<135;i++){
   const r=size*(i<85?1:.8)
   const x=(rng()*2-1)*(2.01-r),y=.26+r+rng()*(4.1-r*2)
   if(y<3.04+r*.7&&Math.abs(x)<.71+r*.80)continue
   if(y<1&&Math.abs(x)<.94+r*.72)continue
   if(x<.66&&y+r>3.84)continue
   if(x>.96&&y-r<.86)continue
   let cost=(x-desiredX)**2+(y-desiredY)**2*.78+(size-r)*4
   if(!crown&&sign*x<0)cost+=.6
   for(const q of used){
     const a=Math.hypot(x-q.x,y-q.y)/(q.r+r)
     if(a<1.05)cost+=(1.05-a)**2*68
   }
   if(cost<best){best=cost;out={x,y,r}}
 }
 return out||{x:sign*1.23,y:2.49,r:.26}
}
const pigment=(h,s,l)=>new T.Color().setHSL(((h+360)%360)/360,s,l,T.SRGBColorSpace)
const ease=(n,a,b)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}
// A loose crescent around the temple opposite the sprout. Slots are stable
// across later pours, and leave space for the observation sheet's nameplate.
const crescent=[
 [-1.23,2.65,.36],[.21,3.43,.33],[-1.24,1.64,.32],[-.57,3.39,.32],
 [-1.72,2.05,.25],[-1.29,3.39,.255],[-1.66,1.17,.255],[-1.78,2.96,.204],
 [-1.13,1.02,.202],[-1.05,2.12,.154],[-1.82,2.51,.154],[-1.81,3.46,.17],
 [-1.78,1.61,.131],[-.78,2.99,.13],[-1.46,.67,.165],[-1.8,.37,.178],
 [-1.11,.43,.135],[-.07,3.94,.123],[.47,3.93,.134],[-1.56,3.11,.105],
 [-1.49,1.94,.089],[-1.94,1.82,.092],[-1.87,.79,.13],[-1.23,.71,.085],
 [-1.49,2.27,.085],[-1.93,2.25,.083],[-.17,3.64,.085],[-1.46,.314,.116]
]
// Bend a living stem towards its new place without sliding its root or
// stretching the flower. The leaves stay attached at their curve parameters.
function makeRoom(f){
 const [x,y,r]=crescent[f.p.i]
 const tip=new T.Vector3(x,y,.32).sub(f.base).applyQuaternion(f.view)
 const bend=new T.Vector3(x*.56+f.base.x*.44,(y+f.base.y)*.5,-1.11)
 bend.sub(f.base).applyQuaternion(f.view)
 const after=new T.QuadraticBezierCurve3(new T.Vector3(),bend,tip)
 const target=new T.TubeGeometry(after,14,.024,7,false)
 const attr=f.tube.attributes.position,initial=attr.array.slice(),dest=target.attributes.position.array
 attr.setUsage(T.DynamicDrawUsage)
 target.dispose()
 for(const l of f.leaves)l.shift=after.getPoint(l.u).sub(f.curve.getPoint(l.u))
 let previous=0
 return {tip,r,blend(k){
   if(k===previous)return
   previous=k
   for(let i=0;i<initial.length;i++)attr.array[i]=initial[i]+(dest[i]-initial[i])*k
   attr.needsUpdate=true
   for(const l of f.leaves)l.mesh.position.copy(l.home).addScaledVector(l.shift,k)
 }}
}
export function garden(parent,spec,image,anchor){
 const root=group(parent),flowers=[]
 const texture=new T.CanvasTexture(image);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 const portrait=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide})
 const stem=mat(0x58933b,17),leaf=mat(0x99cc41,17),rim=mat(0xf7bf52,24)
 const petals=mat(0xffffff,19)
 const circle=new T.TorusGeometry(1,.069,8,40)
 const meshes=[],tubes=[]
 const shock=solid(0xffed78),sweat=solid(0x86edff)
 const axis=new T.Vector3(0,0,1),rot=new T.Quaternion(),cameraFacing=new T.Quaternion()
 const from=new T.Vector3(),to=new T.Vector3()
 function add(p){
   const rand=rng(spec.name+p.i+'s'+p.z)
   const {base:v,orient}=anchor(p)
   const view=orient.clone().invert()
   const used=flowers.map(f=>{
     const pos=f.center.clone().applyQuaternion(view)
     return {x:pos.x,y:pos.y,r:f.r}
   })
   const q=pack(p,rand,spec,used)
   const parent=group(root,v.x,v.y,v.z),g=group(parent)
   parent.quaternion.copy(orient)
   const center=new T.Vector3(q.x,q.y,1.52+rand()*.20)
   const end=center.clone().sub(v.clone().applyQuaternion(view))
   center.applyQuaternion(orient)
   const side=Math.sign(end.x)||1
   const pivot=new T.Vector3(end.x*.45+side*spec.bend,end.y*.40-.11,end.z*.5+.13)
   if(p.z==='pot'||p.z==='air')pivot.y+=.13
   const curve=new T.QuadraticBezierCurve3(new T.Vector3(0,0,0),pivot,end)
   const branch=group(g),leaves=[]
   const tube=new T.TubeGeometry(curve,14,.024,7,false);tubes.push(tube)
   shape(branch,tube,stem).frustumCulled=false
   for(let j=0;j<2;j++){
     const u=curve.getPoint(.31+.27*j),flip=j?-side:side
     const l=orb(branch,j?leaf:stem,u.x+flip*.115,u.y+.059,u.z+.02,.176,.066,.056)
     leaves.push({mesh:l,u:.31+.27*j,home:l.position.clone()})
     l.rotation.z=flip*(.42+rand()*.5);l.rotation.y=rand()*.55
   }
   const flower=group(g,...end.toArray())
   flower.scale.setScalar(q.r)
   const count=spec.petals
   const cluster=new T.InstancedMesh(petalGeo,petals,count)
   meshes.push(cluster)
   const offset=rand()*.5,hue=spec.hue+(rand()-.5)*44
   for(let i=0;i<count;i++){
     const a=i/count*Math.PI*2+offset
     unit.position.set(.66*Math.cos(a),.66*Math.sin(a),.01+.045*(i%2))
     unit.rotation.set(.13,-.21,a)
     unit.scale.set(.40+rand()*.09,Math.min(.4,2.47/count)*spec.round,.135)
     unit.updateMatrix();cluster.setMatrixAt(i,unit.matrix)
     cluster.setColorAt(i,pigment(hue+12*(i%2),.93,.59+.16*(i%2)))
   }
   flower.add(cluster)
   orb(flower,rim,0,0,.084,.58,.58,.14)
   const stamp=shape(flower,disk,portrait,0,0,.229)
   stamp.scale.setScalar(.53)
   shape(flower,circle,rim,0,0,.21).scale.setScalar(.54)
   parent.traverse(o=>o.layers.set(1))
   flowers.push({...q,g,parent,center,flower,p,base:v,phase:rand()*6,tilt:rand()*.25-.125,
     view,curve,tube,branch,leaves,end,turn:new T.Quaternion()})
 }
 // A common double take, then a spring out of the soil. The distance to
 // travel is measured in the camera plane so a wide window cannot strand
 // a flower at its edge. A later arrival gets its own short scare.
 function flee(f,age,flat,edge,top){
   const {flower,branch}=f
   const jitter=Math.sin(f.phase)
   const jolt=ease(age,0,.085)*(1-ease(age,.10,.22))
   const flinch=ease(age,0,.06)*(1-ease(age,.24,.36))
   const release=.27+.052*jitter
   const dart=clamp((age-release)/(.57+.055*Math.cos(f.phase)))
   const tug=ease(age,release-.12,release)
   const pull=ease(age,release,release+.21)
   const spin=flinch*Math.sin(72*age+f.phase)
   flat.worldToLocal(f.g.localToWorld(from.copy(flower.position)))
   // The centre blossoms bolt over the crown and the others sprint left.
   const high=from.y>3.04&&from.x>-.93
   const dir=high&&from.x>-.26?1:-1
   const arc=Math.sin(Math.PI*dart)
   to.copy(from)
   to.x+=dir*(jolt*.089+.036*spin+dart*dart*(edge-dir*from.x+1.1))
   to.y+=jolt*.215-.11*tug*(1-pull)
   to.y+=high?dart*(top-from.y+1.3):.39*arc+.15*Math.abs(Math.sin(dart*10))
   f.g.worldToLocal(flat.localToWorld(to))
   flower.position.copy(to)
   // Bend to the jump, then yank the whole stem up after the blossom.
   branch.position.copy(to).sub(f.room.tip).multiplyScalar(ease(age,release-.02,release+.11))
   branch.position.addScaledVector(f.room.tip,pull)
   branch.scale.setScalar(1-pull)
   branch.visible=pull<1
   flower.quaternion.slerp(f.g.getWorldQuaternion(cameraFacing).invert().multiply(flat.getWorldQuaternion(rot)),flinch+pull*(1-flinch))
   flower.rotateZ(.21*spin-dir*(.28*flinch+dart*2.23))
   flower.scale.x*=1-.18*jolt+.16*tug*(1-pull)
   flower.scale.y*=1+.29*jolt-.18*tug*(1-pull)
   if(!f.panic){
     const mark=group(f.g)
     orb(mark,shock,0,.185,0,.035,.134,.033)
     orb(mark,shock,0,0,0,.041)
     for(const s of [-1,1])orb(mark,sweat,s*.17,.12,0,.022,.078,.026).rotation.z=-s*.65
     mark.traverse(o=>o.layers.set(1))
     f.panic=mark
   }
   const a=f.panic
   a.visible=flinch>0
   a.position.copy(flower.position)
   a.position.y+=f.room.r*1.21+.065
   a.position.z+=.1
   a.scale.setScalar(flinch*Math.min(1,f.room.r*3.9))
   a.rotation.z=-dir*.18
 }
 function pose(time,still,face,sprout,flat,edge,top){
   root.visible=false
   for(const f of flowers){
     const age=flightAge(sprout,f.p,time)
     f.parent.visible=!(sprout?.kind==='curse'&&(still||age>=FLIGHT_TIME))
     if(!f.parent.visible)continue
     root.visible=true
     if(face&&f.p.z!=='pot'&&f.p.z!=='air'){
       // Only the root follows the contact on the rotating face. Blossoms stay upright.
       f.parent.position.copy(f.base).sub(face.position).applyQuaternion(face.quaternion).add(face.position)
     }
     const u=still?1:clamp((time-f.p.born)/.51),t=1-u
     const k=1+2.4*(-t)**3+1.4*(-t)**2
     f.g.scale.setScalar(Math.max(.03,k))
     f.g.rotation.z=still?0:Math.sin(time*2.6+f.phase)*.035
     f.flower.rotation.z=f.tilt+(still?0:Math.sin(time*3+f.phase)*.06)
     f.flower.rotation.x=-.086
     f.flower.rotation.y=-.09*f.x
     if(!sprout)continue
     // Slide the existing crowd aside before the bud unfolds. Any flower
     // planted after that grows directly into the space reserved for it.
     const mix=still?1:ease(time-sprout.born,.05,.94)
     f.room??=makeRoom(f)
     f.room.blend(mix)
     f.flower.position.lerpVectors(f.end,f.room.tip,mix)
     f.flower.scale.setScalar(f.r+(f.room.r-f.r)*mix)
     f.turn.copy(f.view).multiply(rot.setFromAxisAngle(axis,f.tilt+(still?0:Math.sin(time*3+f.phase)*.056)))
     f.flower.quaternion.slerp(f.turn,mix)
     if(age>=0)flee(f,age,flat,edge,top)
   }
 }
 function dispose(){
   parent.remove(root)
   for(const o of [texture,portrait,stem,leaf,rim,petals,circle,shock,sweat,...meshes,...tubes])o.dispose()
 }
 return {add,pose,dispose,flowers,root}
}
