import * as T from './assets/three.js'
import {loadFace} from './face.js'
import {room} from './room.js'

const pi=Math.PI,sin=Math.sin,cos=Math.cos
const clamp=x=>Math.min(1,Math.max(0,x))
const mat=(color,shine=25)=>new T.MeshPhongMaterial({color,shininess:shine,specular:shine>40?0xbaa994:0x242225})
const solid=color=>new T.MeshBasicMaterial({color})
const group=(base,x=0,y=0,z=0)=>{const o=new T.Group();base.add(o);o.position.set(x,y,z);return o}
function shape(base,geo,m,x=0,y=0,z=0){
 const o=new T.Mesh(geo,m);base.add(o);o.position.set(x,y,z);return o
}
const ball=new T.SphereGeometry(1,24,16)
function orb(base,m,x,y,z,a,b=a,c=a){
 const o=shape(base,ball,m,x,y,z);o.scale.set(a,b,c);return o
}
const ring=(p,m,r,b,y)=>{const o=shape(p,new T.TorusGeometry(r,b,12,88),m,0,y);o.rotation.x=pi/2;return o}
function lathe(p,m,profile){
 const geo=new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),96)
 return shape(p,geo,m)
}
function tube(p,m,points,r){
 return shape(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),26,r,10,false),m)
}
const gold=mat(0xecac51,64),mint=mat(0x5bb19c,68),cream=mat(0xffe4ad),brass=mat(0xa35629),green=mat(0x86ba40)
function sprout(p,h){
 const g=group(p)
 tube(g,green,[[0,0,0],[-.02,h*.65,0],[.025,h,0]],.015)
 for(let s of [-1,1]){
  const o=orb(g,s>0?green:mat(0xbad950),s*.118,h+.034,0,.16,.075,.086);o.rotation.z=s*.45
  tube(g,mat(0xd7e981),[[0,h,.012],[.11*s,h+.026,.085],[.246*s,h+.107,.02]],.006)
 }
 return g
}
function planter(p){
 const clay=mat(0xc6663e,21),lip=mat(0xe28657,36)
 lathe(p,clay,[[0,.03],[.88,.03],[.93,.046],[1.025,.15],[1.022,.189],[.968,.206],[.91,.121],[0,.121]])
 ring(p,lip,.994,.029,.186)
 lathe(p,clay,[[0,.115],[.67,.115],[.716,.17],[.87,.795],[.96,.817],[.97,1.027],[.939,1.065],[.87,1.06],[.84,1.02],[.8,.73],[0,.73]])
 ring(p,lip,.939,.039,1.035);ring(p,brass,.916,.037,.80)
 ring(p,cream,.973,.008,.979);ring(p,cream,.973,.008,.863)
 ring(p,brass,.72,.017,.177)
 const deco=new T.OctahedronGeometry(.022)
 for(let i=0;i<40;i++){const a=i*2*pi/40;shape(p,deco,cream,.969*sin(a),.919,.969*cos(a)).scale.y=i%2?.64:1.65}
 orb(p,mat(0x422537),0,.977,0,.845,.054,.845)
 const soil=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),mat(0xffffff,3),660)
 const tmp=new T.Object3D()
 let seed=31
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let k=0;k<660;k++){
   const r=Math.sqrt(rand())*.797,t=rand()*6.283
   tmp.position.set(sin(t)*r,1.017-r*r*.033+rand()*.024,cos(t)*r)
   tmp.rotation.set(rand(),rand(),rand())
   tmp.scale.setScalar(.014+rand()*.044);tmp.scale.y*=.74;tmp.updateMatrix()
   soil.setMatrixAt(k,tmp.matrix);soil.setColorAt(k,new T.Color([0x462930,0x613e35,0x392428,0x492832,0x693f30,0x24191e,0x4a3034,0xa57f63][k%8]))
 }
 p.add(soil)
 // The clear strip of soil between the neck and the right forelock.
 const g=sprout(p,.18);g.scale.setScalar(.7);g.position.set(.375,1.02,.40)
 return g
}
function watering(p){
 const can=group(p)
 // A flared rose, punched holes, tapered spout and enamel body
 const rose=group(can)
 rose.rotation.z=-.73
 lathe(rose,mint,[[.25,0],[.26,.044],[.25,.117],[.103,.23],[.068,.274]])
 ring(rose,gold,.256,.021,.037)
 orb(rose,brass,0,.011,0,.256,.023,.256)
 for(let i=0;i<18;i++){
  const a=i*2.4,r=.217*Math.sqrt(i/18)
  orb(rose,solid(0x623b30),sin(a)*r,-.007,cos(a)*r,.016,.008,.016)
 }
 tube(can,mint,[[.124,.152,0],[.42,.209,0],[1.13,-.06,0],[1.58,-.24,0]],.096)
 const b=group(can,1.57,-.23,0)
 lathe(b,mint,[[0,-.2],[.38,-.2],[.454,-.16],[.397,.62],[.33,.68],[0,.68]])
 ring(b,gold,.44,.024,-.14);ring(b,gold,.377,.025,.64)
 tube(b,mint,[[-.3,.57,0],[-.24,1.004,0],[.27,1.02,0],[.36,.56,0]],.052)
 tube(b,mint,[[.35,.57,0],[.718,.59,0],[.71,.09,0],[.42,-.07,0]],.063)
 orb(b,cream,0,.244,.425,.145,.145,.022)
 orb(b,green,.03,.269,.45,.069,.035,.009).rotation.z=.56
 orb(b,green,-.04,.233,.45,.05,.029,.009).rotation.z=-.48
 return can
}
export {watering,planter,group,orb,solid,mat,ring,shape}
