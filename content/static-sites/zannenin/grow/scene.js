import * as T from './assets/three.js'
import {loadFace} from './face.js?v=2'
import {hairRig} from './hair.js'
import {performer,portrait} from './acting.js'
import {room} from './room.js'
import {group,orb,ring,mat,solid,planter,watering} from './pots.js'
import {garden} from './flowers.js'
import {nursery} from './sprouts.js'
import {twilight} from './curse.js'
import {clamp,zone,eyeArea,facePart} from './grow.js'
import {faceArea} from './reactions.js'
import {tearTracks} from './tears.js'
const slope=Math.atan(2.85/11)
const sin=Math.sin,cos=Math.cos
export async function createStage(canvas,background){
 // The name and photo form is already interactive while the model arrives.
 room(background)
 const gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,2,-2,.1,40)
 const model=await loadFace(gl.capabilities.maxTextureSize,true)
 const hair=hairRig(model.root)
 let act=performer(),flowSince=-10,flowing=false
 const light=new T.DirectionalLight(0xfff1d9,2.1);light.position.set(-4,7,4)
 const rim=new T.DirectionalLight(0xffdea4,3);rim.position.set(-4,5,-4)
 const sky=new T.HemisphereLight(0xfff9fa,0xe6a4b0,1.28)
 scene.add(light,rim,sky)
 for(const lamp of [light,rim,sky])lamp.layers.enable(1)
 // Rotate only the planter around world up. The room, light and pointer stay put.
 const pot=group(scene)
 const seed=planter(pot)
 const flat=group(scene);flat.rotation.x=-slope
 const twins=nursery(pot,seed,flat)
 const shadeRoom=twilight(scene,background)
 const bed=group(pot);bed.rotation.x=-slope
 const face=group(bed,0,2.125*cos(slope),2.125*sin(slope))
 face.add(model.root)
 const tears=tearTracks(face,model.root.getObjectByName('head'))
 const skin=model.root.children.filter(m=>/^(head|ear(back)?[LR]|Mouth \| (perioral skin|lip rim|inner))$/.test(m.name))
 skin.push(...hair.surfaces)
 const axis=new T.Vector3(0,cos(slope),sin(slope))
 const toLocal=new T.Quaternion(),spout=new T.Vector3(),lip=new T.Vector3()
 let yaw=0,inspecting=false,lastHit=null,offerSide=1
 function turn(angle,dragging=false){
   yaw=Math.atan2(sin(angle),cos(angle))
   if(Math.abs(yaw)<1e-6)yaw=0
   pot.rotation.y=yaw
   toLocal.setFromAxisAngle(axis,-yaw)
   inspecting=dragging||(mode==='play'&&yaw!==0);lastHit=null
   return yaw
 }
 function showAim(){inspecting=false}
 const caster=new T.Raycaster(),local=new T.Vector3()
 let span,cx,cy,ar,mode='intro',plants,w,h,photo=false
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const tip=watering(flat),pour=group(flat),bits=[]
 const aqua=mat(0x87eaff,94);aqua.transparent=true;aqua.opacity=.83
 const white=solid(0xf8ffff)
 for(let j=0;j<45;j++)bits.push(orb(pour,j%4?aqua:white,0,0,0,.014,.03,.014))
 const reticle=group(flat)
 ring(reticle,solid(0xffffff),.139,.012,0).rotation.x=0
 const rimColor=solid(0x269bad)
 ring(reticle,rimColor,.158,.009,0).rotation.x=0
 const rayDirection=new T.Vector3(0,-sin(slope),-cos(slope))
 function surface(x,y){
   face.updateWorldMatrix(true,true)
   caster.set(flat.localToWorld(local.set(x,y,7)),rayDirection)
   const hit=caster.intersectObjects(skin.filter(m=>m.visible),false)[0]
   if(!hit)return null
   // Store contact in the neutral head frame so later turns and nods carry the stem.
   const v=face.worldToLocal(hit.point).add(face.position)
   const onHair=!!hit.object.userData.hair
   let part
   if(hit.object.name.startsWith('ear'))part=x<0?'L':'R'
   // The camera looks down into the planter. At 180° the thicker cap
   // puts the centre of the back just above the old crown threshold.
   else if(onHair&&v.z<.10&&v.y<2.92)part='back'
   else if(v.y>2.6)part='top'
   else if(v.z<.48)part='back'
   else if(onHair)part='side'
   else if(v.z>.92&&eyeArea(v.x,v.y))part='eye'
   else if((v.z>.98||hit.object.name==='Mouth | inner')&&Math.abs(v.x)<.232&&Math.abs(v.y-1.34)<.154)part='mouth'
   else if(v.z<.91||Math.abs(v.x)>.615)part='side'
   else part=facePart(v.x,v.y)
   return {part,onHair,base:v.lerp(face.position,.014),depth:7-hit.distance}
 }
 function overLeaves(x,y){
   if(y<.82||y>1.5||Math.abs(x)>1)return false
   return twins.hit(x,y,depth=>{
     if(!yaw&&x>.31&&y<1.15)return false
     return (surface(x,y)?.depth??-Infinity)>depth+.07
   })
 }
 function target(point,previous){
   const {x,y}=point
   // A recoil or blink moves the eyelids under a stationary stream. Hold
   // the contact at the initial aim, never carry it along a deliberate drag.
   if((previous?.z==='eye'||faceArea(previous?.z))&&previous.yaw===yaw&&Math.hypot(x-previous.aimX,y-previous.aimY)<.05){
     return {...previous,x,y}
   }
   if(overLeaves(x,y))return {x,y,yaw,part:'sprout'}
   const edge=y>=2.58||Math.abs(x)>.49
   if(yaw===0&&!edge&&(y<1.54||y>2.04))return {...point,part:zone(x,y),yaw,aimX:x,aimY:y}
   if(lastHit&&lastHit.x===x&&lastHit.y===y&&performance.now()-lastHit.at<64)return lastHit
   const contact=y>1.02&&y<3.34&&Math.abs(x)<1?surface(x,y):null
   if(yaw===0&&contact?.part!=='eye'&&!contact?.onHair){
     const part=eyeArea(x,y)?contact?.part||'cheek':zone(x,y)
     return {...point,part,yaw,aimX:x,aimY:y}
   }
   const part=contact?.part??(zone(x,y)==='pot'?'pot':'air')
   lastHit={x,y,yaw,part,aimX:x,aimY:y,base:contact?.base,at:performance.now()}
   return lastHit
 }
 function anchor({x,y,z,yaw:born=0,base}){
   const orient=new T.Quaternion().setFromAxisAngle(axis,-born)
   let v
   if(z==='air')v=new T.Vector3((Math.sign(x)||1)*clamp(Math.abs(x),1.1,1.68),-.04,.63)
   else if(z==='pot')v=new T.Vector3(clamp(x,-.74,.74),.857+.11*Math.abs(x),.81)
   else {
     const hit=base||surface(x,y)?.base
     if(hit)return {base:hit,orient}
     v=new T.Vector3(clamp(x,-.64,.64),clamp(y,1.18,2.91),.97)
   }
   return {base:v.applyQuaternion(orient),orient}
 }
 function aimCamera(c,x,y,wide,tall){
   Object.assign(c,{left:-wide/2,right:wide/2,top:tall/2,bottom:-tall/2})
   c.position.set(x,y,11).applyAxisAngle(new T.Vector3(1,0,0),-slope)
   c.rotation.x=-slope;c.updateProjectionMatrix()
 }
 function resize(){
   w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return
   ar=w/h
   if(mode==='intro'){
     const mobile=matchMedia('(max-aspect-ratio: 4/5), (max-width: 680px) and (orientation:portrait)').matches
     span=mobile?Math.max(4.62,3.12/ar):Math.max(4.9,5.23/ar)
     cx=mobile?0:span*ar*.219;cy=mobile?1.65:1.35
   }else{
     span=Math.max(5.78,4.32/ar);cx=0;cy=2.09
   }
   aimCamera(camera,cx,cy,span*ar,span)
   gl.setPixelRatio(Math.min(devicePixelRatio,2,1740/w,1440/h));gl.setSize(w,h,false)
   const desk=(canvas.getBoundingClientRect().top+(.5+cy/span)*h-background.getBoundingClientRect().top)/background.clientHeight
   room(background,background.clientWidth/background.clientHeight,desk)
 }
 const observer=new ResizeObserver(resize);observer.observe(canvas)
 function locate(x,y){
   const box=canvas.getBoundingClientRect()
   return {x:clamp(cx+((x-box.left)/box.width-.5)*span*ar,-2,2),y:clamp(cy+(.5-(y-box.top)/box.height)*span,.025,4.12)}
 }
 function change(next,spec,img){
   mode=next;photo=false;act=performer();flowing=false
   if(plants){plants.dispose();plants=null}
   if(spec)plants=garden(bed,spec,img,anchor)
   resize()
 }
 // Ordinary flowers use layer 1. Once the sprout grows they yield the
 // foreground to it and the planter, even when the user rotates the pot.
 function render(c,feature){
   if(!feature||!plants?.root?.visible){
     c.layers.enable(1)
     gl.render(scene,c)
     c.layers.set(0)
     return
   }
   c.layers.set(1)
   gl.render(scene,c)
   c.layers.set(0)
   gl.autoClear=false
   gl.clearDepth()
   gl.render(scene,c)
   gl.autoClear=true
 }
 function draw(t,g,p,on,final=false){
   const intro=mode==='intro'
   const move=final||reduce?0:1
   const x=intro?0:p.x,y=intro?2.83:p.y
   if(final&&g?.sprout)turn(0)
   twins.pose(g,final||reduce,p)
   shadeRoom(g,final||reduce,final)
   const leafAim=!intro&&!final&&!inspecting&&(on?g?.splash?.z==='sprout':overLeaves(x,y))
   const mouthHit=g?.splash?.z==='mouth'
   const faceHit=faceArea(g?.splash?.z)&&Math.hypot(x-g.splash.x,y-g.splash.y)<.24
   const nearSip=mouthHit&&Math.hypot(x-g.splash.x,y-g.splash.y)<.25
   // Keep the watering can out of the way of the eyes when offering a sip.
   const offer=!intro&&(faceHit||(on&&mouthHit)||nearSip||(yaw===0&&zone(x,y)==='mouth'))
   if(faceHit&&Math.abs(x)>.10)offerSide=Math.sign(x)
   else if(!offer||Math.abs(yaw)>.1)offerSide=(Math.abs(yaw)>.1?yaw:x)<0?-1:1
   const dir=intro?1:offer?offerSide:Math.tanh(2.85*x)
   const edge=span*ar/2-.17
   const sx=intro?.74:clamp(x+dir*(leafAim?1.13:offer?1.06:.7),-edge,edge)
   const sy=intro?3.13+.04*sin(2*t)*move:Math.min(cy+span*.5-.25,y+(leafAim?.55:faceHit?.4:offer?.61:on?.98:1.2))
   spout.set(sx,sy,2.8).applyQuaternion(toLocal)
   const expression=final?portrait(g):act(t,g,on,spout,reduce)
   face.rotation.y=(expression.yaw||0)+move*(intro?.044*sin(t*1.25):0)
   face.rotation.x=(expression.pitch||0)+move*.009*cos(t*1.87)
   face.rotation.z=(expression.roll||0)+move*.009*sin(t*1.85)
   model.setWetness(g?Math.min(.99,.12+(g.active-(g.wet.sprout||0))*.19):.13)
   hair.grow(g?.hair||0)
   model.setExpression(expression)
   tears(expression)
   // A touch tap can start and end between two frames. Show the drop without
   // counting any extra water, and leave the smile unobstructed on release.
   const savor=nearSip&&expression.sip!==undefined
   const drinking=mouthHit&&(on||(savor&&!inspecting&&expression.sip>.04))
   const pouring=on||drinking
   if(drinking){
     lip.copy(model.lipCenter)
     flat.worldToLocal(model.root.localToWorld(lip))
   }
   if(plants&&g){
     while(plants.flowers.length<g.seeds.length)plants.add(g.seeds[plants.flowers.length])
     plants.pose(g.clock,final||reduce,face,g.sprout,flat,span*ar/2,span/2+cy)
   }
   const feedback=faceHit&&g.clock-g.face.at<1.72
   const born=faceHit?g.face.at:leafAim&&g?.splash?.z==='sprout'?g.sprout.born:-1
   const firstDrop=born>=0&&!on&&!inspecting&&g.clock-born<.22&&!reduce
   const watching=(feedback||leafAim&&g?.sprout)&&!on&&!firstDrop
   tip.visible=!final&&!inspecting&&!watching
   tip.position.set(sx,sy,2.8)
   if((pouring||firstDrop)&&!flowing)flowSince=t
   flowing=pouring||firstDrop
   const fill=reduce?1:clamp((t-flowSince)/.092)
   tip.rotation.set(0,Math.acos(dir),flowing?.06+.31*fill:.06,'YXZ')
   const scale=intro?.69:.62
   tip.scale.setScalar(scale)
   const glaring=expression.glare&&Math.hypot(x-g.splash.x,y-g.splash.y)<.28
   reticle.visible=!intro&&!final&&!on&&!inspecting&&!savor&&!glaring&&!watching&&!firstDrop
   rimColor.color.setHex(leafAim?0x64ad24:0x269bad)
   reticle.scale.set(leafAim?1.45:1,leafAim?.77:1,1)
   reticle.position.set(x,y,2.6)
   pour.visible=flowing&&!final
   if(pour.visible){
     bits.forEach((d,i)=>{
       const u=(t*2.64+i*.179)%1
       if(firstDrop){
         const fall=clamp((g.clock-born-i*.021)/.144)
         d.visible=i<4&&fall>0&&fall<1
         if(!d.visible)return
         d.position.set(sx+(x-sx)*fall,sy+(y-sy)*fall+.43*fall*(1-fall),2.7)
         d.scale.set(.023,.047,.023)
         d.rotation.z=-Math.atan2(x-sx,y-sy+.43*(1-2*fall))
         return
       }
       if(drinking){
         const opening=expression.sip||0
         const v=(t*2.98+i*.381966)%1
         d.visible=i<18&&v<=fill&&opening>.055
         if(!d.visible)return
         const spread=(.078-.073*v)*opening
         d.position.set(sx+(lip.x-sx)*v+cos(i*2.4)*spread,
           sy+(lip.y-sy)*v+.25*v*(1-v)+sin(i*2.4)*spread*.5,
           2.8+(lip.z+.016-2.8)*v)
         d.rotation.z=-Math.atan2(lip.x-sx,lip.y-sy+.25*(1-2*v))
         d.scale.set(.014,.034,.014).multiplyScalar(Math.sqrt(opening))
         return
       }
       if(i<35){
         d.visible=u<=fill&&(!faceHit||i<22)
         const a=i*2.4
         const width=faceHit?.077-.047*u:.127-.071*u
         d.position.set(sx+(x-sx)*u+cos(a)*width,sy+(y-sy)*u+.54*u*(1-u)+sin(a)*.027,2.8-.46*u)
         d.scale.set(.012,.035+u*.024,.012)
         d.rotation.z=-Math.atan2(x-sx,y-sy+.54-1.08*u)
       }else{
         d.visible=fill===1
         d.position.set(x+cos(i*2.4)*.38*u,y+.22*sin(u*3.14)-u*u*.27,2.42)
         d.scale.setScalar(.013+.007*(i%3))
       }
     })
   }
   if(final){
     const c=new T.OrthographicCamera(-3,3,2,-2,.1,40)
     aimCamera(c,0,2.1,5.36,4.84)
     gl.setPixelRatio(1);gl.setSize(1340,1210,false);render(c,g.sprout)
     photo=true
   }else if(!photo)render(camera,g?.sprout)
 }
 resize()
 return {draw,change,locate,target,turn,showAim}
}
