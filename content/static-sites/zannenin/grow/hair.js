import * as T from './assets/three.js'

const ease=T.MathUtils.smoothstep
const clamp=T.MathUtils.clamp

// The two ink groups in the VRM each contain several different pieces.
// Deform each run with the same function as its matching coloured surface.
// Working copies keep picking and rendering together without touching the VRM.
export function hairRig(head){
 const pieces=head.children.filter(m=>m.userData.hair)
 const surfaces=pieces.filter(m=>/\| (Crown|Side locks|Nape)$/.test(m.name))
 if(!pieces.length)throw Error('Missing integrated hair model')
 const jobs=pieces.map(mesh=>{
   const pos=mesh.geometry.attributes.position
   const original=pos.array.slice(),out=pos.array
   pos.setUsage(T.DynamicDrawUsage)
   let index=0
   const runs=Object.entries(mesh.userData.hair).map(([name,n])=>{
     const start=index
     index+=3*n
     const role=/^cap/.test(name)?'cap':/^side/.test(name)?'side':/^tie/.test(name)?'tie':/^tail/.test(name)?'tail':'nape'
     return {start,end:index,role}
   })
   const from=Math.min(...runs.map(r=>({cap:0,side:.16,tie:.48,tail:.52,nape:.29})[r.role]))
   const ready=Math.max(...runs.map(r=>({cap:.47,side:.76,tie:.61,tail:1,nape:.48})[r.role]))
   let complete=false
   return f=>{
     mesh.visible=f>from
     if(!mesh.visible)return
     if(f>=ready){
       if(complete)return
       out.set(original)
       complete=true
     }else{
       complete=false
       const tip=242-1130*clamp((f-.30)/.46,0,1)
       const tail=ease(f,.52,1)
       const tie=ease(f,.48,.61)
       const taperX=332-.00061*Math.max(0,-tip-296)**2
       const taperZ=348-.12*clamp(232-tip,0,790)
       for(const {start,end,role} of runs){
         for(let i=start;i<end;i+=3){
           const x=original[i],y=original[i+1],z=original[i+2]
           const sign=x<0?-1:1
           let a=x,b=y,c=z
           if(role==='cap'){
             const start=.33*clamp((588-y)/955,0,1)
             const r=.73+.27*ease(f,start,start+.112)
             a=x*r;b=100+(y-100)*r;c=-42+(z+42)*r
           }else if(role==='nape'){
             const r=ease(f,.29,.48)
             a=x*r;b=-260+(y+260)*r;c=-90+(z+90)*r
           }else if(role==='side'){
             // Grow along the real strand. Gather only the unfinished end
             // into a point instead of chopping the lock off horizontally.
             const k=1-ease(y,tip,tip+110)
             const r=.58+.42*ease(f,.16,.32)
             a=(x+(sign*taperX-x)*k)*r
             b=125+(Math.max(y,tip)-125)*r
             c=(z+(taperZ-z)*k)*r
           }else{
             const r=role==='tie'?tie:tail
             a=sign*406+(x-sign*406)*r
             b=254+(y-254)*r
             c=-212+(z+212)*r
           }
           out[i]=a;out[i+1]=b;out[i+2]=c
         }
       }
     }
     pos.needsUpdate=true
     if(surfaces.includes(mesh)){
       mesh.geometry.computeBoundingBox()
       mesh.geometry.computeBoundingSphere()
     }
   }
 })
 let previous=-1
 function grow(amount){
   if(amount===previous)return
   previous=amount
   for(const job of jobs)job(amount)
 }
 grow(0)
 return {surfaces,grow}
}
