// 三度見草. Geometry is authored in flower-local space, facing +Z.
// Static details share buffers so the finest roots do not cost a draw apiece.
import * as T from './assets/three.js'
import {group,orb,shape,solid} from './pots.js'
import {clamp,rng,FIRST_EYE} from './grow.js'

const {PI:pi,sin,cos,abs,pow,sqrt,exp}=Math
const tau=2*pi,vec=(...p)=>new T.Vector3(...p)
const ease=(x,l,h)=>{const t=clamp((x-l)/(h-l));return t*t*(3-2*t)}
const col=x=>new T.Color(x)
const black=solid(0x090209)
const dry=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:9,specular:0x0c0408})
const silk=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:31,specular:0x350e1c})
const amber=col(0xe04a21),deep=col(0x190418),wine=col(0x820b21),tar=col(0x0b030c)

// A continuous grid for a fluted petal, a mask or a curved, tapering barb.
function batch(){
 const p=[],c=[],index=[]
 function grid(n,m,fn){
   const first=p.length/3
   for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
     const [x,y,z,tint]=fn(i/n,j/m)
     p.push(x,y,z);c.push(tint.r,tint.g,tint.b)
     if(i===n||j===m)continue
     const a=first+i*(m+1)+j,b=a+m+1
     index.push(a,a+1,b,b,a+1,b+1)
   }
 }
 function thread(points,r,from,to=from,tip=.01,n=10,m=5){
   const path=new T.CatmullRomCurve3(points.map(a=>vec(...a)))
   // Parallel transport avoids a twist at the hooked end of each stamen.
   const normal=vec(0,0,1),binormal=vec(),dir=vec(),q=vec(),v=vec()
   grid(n,m,(u,s)=>{
     if(!s){
       path.getPoint(u,q);path.getTangent(u,dir)
       if(abs(normal.dot(dir))>.999)normal.set(0,1,0)
       binormal.crossVectors(dir,normal).normalize()
       normal.crossVectors(binormal,dir).normalize()
     }
     const w=r*(1-(1-tip)*u)
     v.copy(q).addScaledVector(normal,w*cos(tau*s)).addScaledVector(binormal,w*sin(tau*s))
     return [v.x,v.y,v.z,from.clone().lerp(to,u)]
   })
 }
 function mesh(parent,material=dry){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
   geo.setIndex(index);geo.computeVertexNormals()
   return shape(parent,geo,material)
 }
 return {grid,thread,mesh}
}

function corolla(base,random){
 const petals=[]
 for(const [count,radius,width,offset,inner] of [[13,.88,.18,.11,false],[9,.676,.201,.31,true]]){
   for(let i=0;i<count;i++){
     const a=offset+tau*i/count,phase=random()*tau,turn=random()-.5
     const size=radius*(.86+.21*random())*(1+.13*abs(cos(a)))
     const twist=turn*.41,tear=.58+random()*.31
     const patch=batch(),rib=inner?col(0xfb5523):col(0xaf1f35)
     const edge=inner?col(0xb41527):col(0x740f27)
     const tissue=inner?col(0x6b0017):col(0x290a1b)
     patch.grid(46,24,(u,s)=>{
       const v=2*s-1,w=abs(v),shrivel=ease(u,.55,1)
       const fray=1+.135*sin(57*u+v*3+phase)*w**5-.51*exp(-((u-tear)**2)*1700)*w**6
       const lace=sin(pi*u)**.72*(.63+.88*u)*fray
       const capillary=abs(sin(29*u-6*w+1.6*sin(8*u+v*3)+phase))**14
       const vein=exp(-v*v*171)
       const lobe=sin(19*u+phase+v*2)*w*w
       const x=width*v*lace+twist*u*u+.026*sin(12*u+phase)*u
       const y=.095+size*(u-.047*w*w+.033*lobe-.112*shrivel**2)
       const z=.13*sin(4.4*u)+.043*sin(7*u+phase)*u+width*lace*(.55*v*v+.25*lobe+
         .085*vein+.05*capillary)+.094*shrivel*sin(phase+5*v)+turn*v*u*.22
       const color=deep.clone().lerp(tissue,ease(u,.11,.58)).lerp(rib,vein*.71+.25*capillary)
       color.lerp(edge,w**5).lerp(tar,.84*shrivel).multiplyScalar(.71+.48*random())
       return [x,y,z,color]
     })
     const socket=group(base,0,0,inner?.01:-.085)
     socket.rotation.z=a
     const p=patch.mesh(socket,silk)
     petals.push({p,phase,inner,delay:random()*.37})
   }
 }
 return (age,t,awake)=>{
   for(const {p,phase,inner,delay} of petals){
     const open=ease(age,.79+delay+(inner?.26:0),1.75+delay+(inner?.26:0))
     p.rotation.x=1.49-open*((inner?1.25:1.39)+.19*sin(phase)+.095*sin(t*1.65+phase)+awake*.11)
     p.rotation.y=.27*cos(phase+.84*t)+.09*sin(3*t+phase)
     p.scale.x=.28+.72*open
   }
 }
}

// The longest filaments droop from the calyx. Hooks turn back towards
// the face, and each bundle swings independently from a single attachment.
function filaments(base,random){
 const fringe=batch(),bundles=[]
 for(let j=0;j<46;j++){
   const a=tau*j/46+.05*random(),s=sin(a),c=cos(a)
   const r=.52+random()*.41,h=.95+.31*random(),curl=(random()-.5)*.54
   fringe.thread([[s*.21,c*.27,-.08],[s*.455,c*.5,.02],
     [s*r*.8+c*curl,c*r*h*.82-s*curl,-.145],[s*r*.94+c*curl*.58,c*r*h-s*curl*.58,.033]],
     .008+random()*.012,deep,j%4?wine:amber,.012,16)
   if(j%2===0){
     const x=s*.4,y=c*.467
     fringe.thread([[x,y,.134],[x*.91,y*.91,.25],[x*.76,y*.74,.299]],
       .023,tar,j%3?col(0xa56038):amber,.004,7)
   }
 }
 fringe.mesh(base,silk)
 for(const s of [-1,1])for(let k=0;k<4;k++){
   const b=group(base,s*(.30+.063*k),-.19+.151*k,-.023)
   const brush=batch(),reach=.87+random()*.46
   const at=(u,bias=0)=>[s*(.166*sin(7*u+k*.5)+.092*sin(14*u+1.2*k)*u+.15*u+bias),
     -u*reach,.194*sin(4.27*u+k)+.015]
   const track=Array.from({length:9},(_,i)=>at(i/8))
   brush.thread(track,k%2?.022:.033,tar,wine,.015,32,7)
   for(let i=0;i<11;i++){
     const u=.13+i*.068,[x,y,z]=at(u),d=i%2?-s:s
     const length=.045+.089*random()
     brush.thread([[x,y,z],[x+d*length*.53,y+.023,z+.037],[x+d*length,y+.113,z+.024]],.018*(1-u*.72),deep,wine,.01,5)
   }
   for(let i=0;i<4;i++){
     const off=.117*(random()-.5)
     brush.thread(track.map(([x,y,z],j)=>[x+off+.034*sin(i+j*3),y*(1+.25*random()*(j/8)),z+off]),.009,tar,deep,.025,18,4)
   }
   brush.mesh(b,silk)
   bundles.push({b,phase:k+s*2,s})
 }
 return (age,t)=>{
   for(const {b,phase,s} of bundles){
     b.scale.setScalar(.001+ease(age,1.05+.11*phase,2.5+.16*phase))
     b.rotation.z=(s<0 ? .2 : 0)+.12*s*sin(t*1.39+phase)+.053*sin(3.28*t+phase)
     b.rotation.x=.12*cos(t+phase)
   }
 }
}

// One continuous relief. The porcelain narrows near the chin. Compute
// the same depth field for the crazing, gums and tear tracks so they sit
// on the surface even when the pot is seen from one side.
const sizeY=.471
function width(y){
 return .309*sqrt(Math.max(.00001,1-(y/sizeY)**2))*(.67+.33*ease(y,-.325,.062))
}
function relief(x,y){
 const a=abs(x),eye=((a-.132)/.116)**2+((y-.067)/.105)**2
 const third=(x/.114)**2+((y-.276)/.116)**2
 const lipX=.148+.016*sin(22*y)+.012*cos(36*y)
 const mouth=(x/lipX)**2+((y+.232-.051*(x/.14)**2)/.168)**2
 const bridge=exp(-((x/.041)**2+((y-.027)/.124)**2))
 const nose=exp(-((x/.053)**2+((y+.038)/.043)**2))
 const cheek=exp(-(((a-.191)/.062)**2+((y+.065)/.065)**2))
 const brow=exp(-(((a-.127)/.095)**2+((y-.169-.25*a)/.039)**2))
 const socket=Math.min(eye,third)
 const z=.17*sqrt(Math.max(0,1-(x/width(y))**2))*sqrt(Math.max(0,1-(y/sizeY)**2))
    -.056*exp(-eye)-.048*exp(-third)+.075*bridge+.057*nose+.034*cheek+.021*brow
    +.018*exp(-((mouth-1)**2)*24)-.117*(1-ease(mouth,.47,1.07))
 return {z,mouth,socket}
}
const point=(x,y,lift=.004)=>[x,y,relief(x,y).z+lift]
function porcelain(mask,random){
 const ivory=col(0xe7d4ab),fog=col(0x877359),decay=col(0x40222a),stain=col(0x480910)
 const face=batch(),marks=batch()
 face.grid(125,119,(u,v)=>{
   const y=(2*u-1)*sizeY,lon=(v-.5)*pi,x=width(y)*sin(lon),a=abs(x)
   const {z,mouth,socket}=relief(x,y)
   const color=ivory.clone().lerp(fog,.17+.25*abs(sin(57*x+8*sin(y*12)))+.17*random())
   const line=.5+.5*sin(237*x+sin(y*39)+3*cos(y*8)+sin(x*68))
   color.lerp(decay,.68*(1-ease(socket,.74,2.5))+.19*line)
   color.lerp(stain,(1-ease(mouth,.8,1.73))*.91)
   const rivulet=exp(-(((a-.138+.08*y-.012*cos(34*y))/.062)**2))
   color.lerp(decay,.9*rivulet*ease(-y,0,.19)*line)
   color.multiplyScalar((.72+.41*random())*(1-.8*pow(abs(2*v-1),3)))
   color.lerp(tar,1-ease(Math.min(socket*1.13,mouth),.76,1.05))
   return [x,y,z,color]
 })
 face.mesh(mask)
 // Fissures spread from the sockets and along the brittle edge of the chin.
 for(const s of [-1,1]){
   for(let i=0;i<13;i++){
     let x=s*(.111+random()*.108),y=.09+.094*(random()-.5)
     if(i>8){x=s*(.055+.06*random());y=.30+.039*random()}
     const points=[point(x,y)],dy=i<6?-.034:.025
     for(let j=1;j<=8;j++){
       x+=s*(.004+.049*(random()-.4));y+=dy*(.21+random()*1.22)
       if(abs(y)>.453||abs(x)>.96*width(y))break
       points.push(point(x,y))
       if(j===3)marks.thread([point(x,y),point(x-.021*s,y+dy*.18),point(x-.041*s,y+dy*1.08)],.0034,decay,tar,.03,4,3)
     }
     if(points.length>2)marks.thread(points,.005+random()*.0031,tar,decay,.07,13,4)
   }
   for(let j=0;j<5;j++){
     const x=.102+.02*j,points=[]
     for(let i=0;i<12;i++){
       const y=.036-i*.029
       points.push(point(s*(x+.023*sin(i*.46)+.004*cos(i*2.4+j)-i*i*.00048),y))
     }
     marks.thread(points,.0085,tar,j%2?decay:stain,.05,17)
   }
   marks.thread([point(.041*s,-.06),point(.029*s,-.038),point(.012*s,-.073)],.013,tar,tar,.25,7)
 }
 marks.mesh(mask)
 // Two broken rows of individually rooted, recurved teeth over a deep cavity.
 const teeth=batch()
 for(const sign of [1,-1]){
   for(let i=-8;i<=8;i++){
     const a=i*.155,x=.144*sin(a)+.004*random(),h=sign*cos(a)
     let y=-.232+.164*h+.051*(x/.14)**2
     for(let k=0;k<5;k++)y+=sign*(1-relief(x,y).mouth)*.056
     const z=relief(x,y).z+.007
     const length=(.04+random()*.06)*(i%4===0?1.25:1)
     teeth.thread([[x,y,z],[x*.94,y-.023*sign,z+.012],[x*.78+.01*sin(i*3),y-length*sign,z-.029]],
       .014+.003*random(),decay,i%3?ivory:fog,.054,7,6)
   }
 }
 teeth.mesh(mask,silk)
 // An almost black backing gives the face volume from oblique views.
 orb(mask,black,0,.025,-.047,.303,.446,.139)
}

function eye(mask,side){
 const socket=group(mask,side*.133,side?.071:.277,side?.133:.112)
 socket.rotation.set(0,side*.24,side*-.087)
 const lid=group(socket)
 const uniform={gaze:{value:new T.Vector2()},pupil:{value:.19}}
 const vitreous=new T.ShaderMaterial({
   uniforms:uniform,
   vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`
   varying vec3 p;
   uniform vec2 gaze;
   uniform float pupil;
   void main(){
     vec2 q=p.xy-gaze;
     float r=length(q),a=atan(q.y,q.x);
     float fiber=sin(a*44.+r*9.)*.09+.5+.22*cos(19.*a-r*8.);
     float vein=smoothstep(.89,1.,sin(a*18.+4.*sin(a*5.+r*8.)));
     vec3 color=mix(vec3(1.,.922,.709),vec3(.44,.026,.017),.43*vein+.7*smoothstep(.62,1.,length(p.xy)));
     vec3 iris=mix(vec3(.31,.005,.008),vec3(1.,.37,.096),fiber);
     iris+=vec3(.45,.29,.082)*exp(-130.*(r-.32)*(r-.32));
     iris=mix(iris,vec3(.045,.002,.003),smoothstep(.40,.54,r));
     color=mix(iris,color,smoothstep(.545,.58,r));
     color=mix(vec3(.009,.001,.006),color,smoothstep(pupil-.017,pupil+.021,r));
     color*=.32+.68*pow(max(.001,p.z),.56);
     color+=vec3(1.,.98,.82)*(1.-smoothstep(.038,.112,length(q-vec2(-.146,.153))));
     color+=vec3(.86,.45,.3)*(1.-smoothstep(.015,.041,length(q-vec2(.142,-.12))));
     gl_FragColor=vec4(color,1.);
   }`
 })
 orb(socket,black,0,0,-.004,.124,.103,.048)
 orb(lid,vitreous,0,0,.026,side?.086:.077,side?.068:.086,.053)
 return (age,t,x,y,lock)=>{
   const start=side<0?FIRST_EYE:side?2.52:3.21
   const open=ease(age,start,start+(side?.118:.09))
   lid.visible=open>.003
   lid.scale.y=.003+open
   uniform.pupil.value=.16+.19*(1-lock)+.025*sin(3*t+side)
   const gaze=uniform.gaze.value
   gaze.x=(1-lock)*(-.23*side+.1*sin(7*t))+lock*x
   gaze.y=(1-lock)*.13*cos(4*t+side)+lock*y
 }
}

export function cursed(base){
 const random=rng('mitsumegusa')
 // Keep the rightmost bracts inside a portrait phone viewport without
 // narrowing the mask or letting the roots brush across the other face.
 const crown=group(base)
 crown.scale.x=.81
 const petals=corolla(crown,random),hair=filaments(crown,random)
 const mouth=group(base,0,0,.152)
 orb(mouth,black,0,.013,-.03,.415,.53,.2)
 const neck=orb(mouth,black,0,0,.15,.273,.35,.22)
 const mask=group(mouth,0,0,.163)
 porcelain(mask,random)
 const eyes=[-1,1,0].map(s=>eye(mask,s))
 return (age,t,aim,still)=>{
   const lock=ease(age,3.15,3.31)
   const spy=ease(age,4.25,4.65)*(1-ease(age,6.7,6.83))
   const lurch=still?0:ease(age,3.2,3.39)*(1-ease(age,3.54,4.46))
   const reach=still?0:ease(age,6.72,6.96)*(1-ease(age,7.25,8.42))
   const breath=.022*sin(t*2.18)
   const lean=still?0:.128*lurch+.221*reach
   petals(age,t,lock);hair(age,t)
   mouth.scale.setScalar(.01+ease(age,1.42,2.03))
   mask.rotation.z=-.18+.36*lock+.054*sin(t*1.56)-.42*ease(age,6.71,6.83)
   mask.rotation.x=.29*(1-lock)-.08+breath
   mask.rotation.y=-.44*(1-lock)+.12+spy*.16
   mask.position.z=.13+.16*ease(age,1.79,2.34)+breath+lean*1.24
   neck.scale.z=mask.position.z*.69
   neck.position.z=mask.position.z*.43
   mask.scale.setScalar(1+lean+.064*lock)
   const x=spy*clamp(((aim?.x??0)-1.27)*.091,-.285,.22)
   const y=spy*clamp(((aim?.y??0)-2.62)*.116,-.26,.22)
   for(const look of eyes)look(age,t,x,y,lock)
 }
}

// In portrait play the room extends beyond the WebGL canvas. Fade the
// entire backdrop, then bake the vignette into the full-frame card only.
export function twilight(scene,background){
 const amount={value:0}
 const plane=shape(scene,new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:{amount},depthWrite:false,depthTest:false,blending:T.NoBlending,
   vertexShader:'varying vec2 screen;void main(){screen=position.xy;gl_Position=vec4(screen,.999,1.);}',
   fragmentShader:`
   varying vec2 screen;
   uniform float amount;
   void main(){
     float r=length(screen-vec2(.23,.24));
     float fringe=smoothstep(.07,1.23,r);
     float a=amount*mix(.57,.95,fringe);
     vec3 tint=mix(vec3(.245,.032,.025),vec3(.024,.005,.045),fringe);
     gl_FragColor=vec4(tint*a,a);
   }`
 }))
 plane.frustumCulled=false;plane.renderOrder=-500
 return (game,still,final)=>{
   const active=game?.sprout?.kind==='curse'
   plane.visible=active&&final
   if(!active){
     if(background.style.opacity)background.style.opacity=''
     return
   }
   const age=game.clock-game.sprout.born
   amount.value=still ? .93 : .41*ease(age,.9,2.76)+.50*ease(age,2.99,3.59)+.08*ease(age,6.12,6.83)
   const opacity=(1-.79*amount.value).toFixed(3)
   if(background.style.opacity!==opacity)background.style.opacity=opacity
 }
}
