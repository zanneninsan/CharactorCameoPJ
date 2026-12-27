import * as T from './assets/three.js'
import {group,orb,shape,solid} from './pots.js'
import {clamp} from './grow.js'

// Cache a path on each cheek in head space. The pooled water, trail and
// moving bead inherit the face tilt and the horizontal turn of the pot.
export function tearTracks(face,head){
 const tracks=group(face)
 const aqua=new T.MeshPhongMaterial({color:0x70d4ff,shininess:96,specular:0xffffff,
   transparent:true,opacity:.82,depthWrite:false})
 const shine=solid(0xf3ffff)
 const ray=new T.Raycaster()
 const segments=30
 const paths=[]
 function attach(side){
   const points=[]
   face.updateWorldMatrix(true,true)
   const direction=new T.Vector3(0,0,-1).transformDirection(face.matrixWorld)
   for(let i=0;i<=10;i++){
     const u=i/10
     const x=side*(.377+.017*Math.sin(4*u)-.073*u*u)
     const p=new T.Vector3(x,1.709-.423*u,2).sub(face.position)
     ray.set(face.localToWorld(p),direction)
     const hit=ray.intersectObject(head,false)[0]
     if(!hit)return
     const v=face.worldToLocal(hit.point)
     v.z+=.018+.024*(1-u)**5
     points.push(v)
   }
   const path=new T.CatmullRomCurve3(points)
   const line=shape(tracks,new T.TubeGeometry(path,segments,.012,6),aqua)
   const pool=group(tracks)
   pool.position.copy(points[0])
   orb(pool,aqua,0,0,0,.062,.023,.024).rotation.z=side*.23
   orb(pool,shine,-.009,.008,.025,.024,.007,.008)
   const drop=group(tracks)
   orb(drop,aqua,0,0,0,.037,.056,.03)
   orb(drop,shine,-.011,.015,.03,.012,.017,.009)
   line.renderOrder=71
   paths.push({line,pool,drop,path,side})
 }
 return pose=>{
   const wet=pose.tears||0
   tracks.visible=wet>.015
   if(!tracks.visible)return
   if(!paths.length){attach(-1);attach(1)}
   for(const {line,pool,drop,path,side} of paths){
     const elapsed=pose.tearTime-(side>0?.56:.37)
     const end=clamp(elapsed*1.17)**1.65
     const start=clamp((elapsed-.68)*1.8)**1.6
     const a=Math.floor(segments*start),b=Math.floor(segments*end)
     line.geometry.setDrawRange(a*36,(b-a)*36)
     pool.scale.setScalar(wet*(1-.48*end))
     drop.visible=elapsed>0
     drop.scale.setScalar(wet*clamp(elapsed*4))
     path.getPointAt(end,drop.position)
     if(elapsed>.855)drop.position.y-=2.7*(elapsed-.855)**2
   }
 }
}
