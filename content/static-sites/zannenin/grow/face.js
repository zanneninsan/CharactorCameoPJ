import * as T from './assets/three.js'
import {expression,channel} from './expressions.js'

const light=`
 vec3 n=normalize(N);
 if(n.z<0.)n=-n;
 float d=dot(n,normalize(vec3(-.74,.62,.42)));
 float rim=pow(max(0.,1.-n.z),2.);
 vec3 shade=mix(vec3(.925,.837,.875),vec3(1.025,1.01,1.),smoothstep(-.85,.83,d));
 col.rgb=col.rgb*shade+rim*vec3(.14,.125,.11)*smoothstep(-.3,.5,d);
`
const skin=`
 // Smooth lighting across the seam without painting over the VRM skin palette.
 float edgeX=1.-smoothstep(306.,367.,abs(P.x));
 float field=edgeX*smoothstep(-317.,-232.,P.y)*(1.-smoothstep(-48.,46.,P.y))*smoothstep(61.,137.,P.z);
 float t=smoothstep(-370.,335.,-P.x+.48*(P.y+139.));
 col.rgb=mix(col.rgb,base*mix(vec3(.932,.851,.89),vec3(1.025,1.013,1.002),t),field);
 float gloss=pow(max(0.,dot(n,normalize(vec3(-.36,.42,1.)))),40.);
 col.rgb+=gloss*vec3(.12,.147,.15)*(.46+wet)*smoothstep(0.,180.,P.y);
`
const highlight=`
 vec2 center=vec2(764.5/2100.,602.5/1340.);
 vec2 src=U-center;
 vec2 dst=(src-spark.xy/vec2(2100.,1340.))/spark.z;
 vec3 iris=col.rgb;
 if(length(src)<.076)iris=min(iris,vec3(.404,.396,.424));
 float light=texture2D(paint,center+dst).r;
 float white=clamp((pow(light,2.2)-.151)*1.201,0.,1.)*float(length(dst)<.076);
 col.rgb=mix(col.rgb,sqrt(mix(iris*iris,vec3(1.),white)),spark.w);
`
// Game lighting only. The unlit VRM's support surface beneath the lips
// otherwise produces a rectangular highlight. Share the lighting normal
// across both skin meshes, without changing positions, UVs or morph data.
const softenMouth=true
const mouthLighting=`
       float radius=length((position.xy-vec2(0.,-383.))/vec2(211.,156.));
       float localMask=(1.-smoothstep(.77,1.10,radius))*smoothstep(202.,302.,position.z);
       vec3 lowerFace=normalize(vec3(.0038*position.x,-.51+.0013*(position.y+384.),1.));
       N=normalMatrix*mix(normal,lowerFace,localMask);
`
function material(p,tex,wet,planter){
 const lit=p.flush||/^(ear(back)?[LR]|neck)$/.test(p.name)
 const facialSkin=p.name==='head'||p.name==='Mouth | perioral skin'
 return new T.ShaderMaterial({
   uniforms:{paint:{value:tex},wet,scaleU:{value:1},opacity:{value:1},spark:{value:new T.Vector4(0,0,1,0)}},
   vertexShader:`
     ${p.follow!=null?'attribute float headWeight;uniform mat3 toChest;':''}
     varying vec2 U;varying vec3 P,N;
     void main(){
       U=uv;P=position;
       ${facialSkin&&softenMouth?mouthLighting:'N=normalMatrix*normal;'}
       vec3 localPoint=${p.follow!=null?'mix(toChest*position,position,headWeight)':'position'};
       ${planter&&p.hair&&/Tail|Twin/.test(p.name)?`
       // The figure has no body here. Let the hanging ends settle onto the
       // desk in world space as the pot turns. The source vertices stay intact.
       vec4 w=modelMatrix*vec4(localPoint,1.);
       float depth=max(0.,.45-w.y);
       float arc=.413*tanh(depth/.413);
       float radius=length(w.xz);
       float rim=(1.-smoothstep(1.04,1.43,w.y))*max(0.,1.008-radius);
       w.xz+=w.xz/max(.1,radius)*(rim+.278*(depth-arc));
       w.y+=depth-arc;
       gl_Position=projectionMatrix*viewMatrix*w;`:
       'gl_Position=projectionMatrix*modelViewMatrix*vec4(localPoint,1.);'}
     }`,
   fragmentShader:`
     uniform sampler2D paint;
     uniform float wet,scaleU,opacity;
     uniform vec4 spark;
     varying vec2 U;varying vec3 P,N;
     void main(){
       vec4 col=texture2D(paint,vec2(U.x*scaleU,U.y));
       ${p.name==='mouth'?`
       // Keep a subpixel lip stroke legible at gameplay scale. At close range
       // retain the original taper and gap in the source texture.
       float footprint=length(fwidth(U)*vec2(1344.,432.));
       float boost=smoothstep(4.,18.,footprint);
       col.a=mix(col.a,min(1.,col.a*2.35),boost);
       col.rgb=mix(col.rgb,min(col.rgb,vec3(.22,.105,.12)),boost);`:''}
       ${p.hair&&p.alpha?'if(col.a<'+Number(p.cutoff).toFixed(5)+')discard;col.a=1.;':p.alpha?'col.a*=opacity;if(col.a<.025)discard;':'col.a=1.;'}
       vec3 base=col.rgb;
       ${lit?light:''}
       ${p.flush?skin:''}
       ${p.name.startsWith('Iris.')?highlight:''}
       gl_FragColor=col;
     }`,
   transparent:p.alpha,side:p.double?T.DoubleSide:T.FrontSide,depthWrite:true,forceSinglePass:true
 })
}

// Format 2 stores 16-bit deltas in two byte planes, one channel at a time.
// Accumulate modulo 65536. Only UVs can exceed the signed range. Triangle
// corners have separate channels to preserve the original index order.
function unpack(buffer,offset,count,channels,scale,unsigned=false){
 const length=count*channels
 const bytes=new Uint8Array(buffer,offset,2*length)
 const out=scale===1?new Uint16Array(length):new Float32Array(length)
 for(let c=0,i=0;c<channels;c++){
   let value=0
   for(let j=c;j<length;j+=channels,i++){
     value=(value+bytes[i]+(bytes[i+length]<<8))&65535
     out[j]=(unsigned?value:(value<<16)>>16)/scale
   }
 }
 return out
}

// Relative morph targets are evaluated in head coordinates. The CPU geometry
// is also the raycast surface used by water, tears and the moving mouth.
export function partGeometry(p,buffer){
 const geometry=new T.BufferGeometry()
 const base=unpack(buffer,p.position,p.count,3,p.hair?16:32)
 const targets=Object.entries(p.targets).map(([key,offset])=>({key,delta:unpack(buffer,offset,p.count,3,32),last:0}))
 const position=new T.BufferAttribute(targets.length?base.slice():base,3)
 if(targets.length)position.setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',position)
 // Only the lit materials read vertex normals.
 if(p.normal!=null)geometry.setAttribute('normal',new T.BufferAttribute(unpack(buffer,p.normal,p.count,3,511),3))
 geometry.setAttribute('uv',new T.BufferAttribute(unpack(buffer,p.uv,p.count,2,32768,true),2))
 geometry.setIndex(new T.BufferAttribute(unpack(buffer,p.index,p.indices/3,3,1,true),1))
 function update(weights){
   if(!targets.some(t=>t.last!==(weights[t.key]||0)))return
   const out=position.array
   out.set(base)
   for(const t of targets){
     const value=t.last=weights[t.key]||0
     if(!value)continue
     const d=t.delta
     for(let i=0;i<out.length;i++)out[i]+=d[i]*value
   }
   position.needsUpdate=true
 }
 return {geometry,position,update}
}
async function get(name){
 // Load the manifest from the same build as its decoder. The model itself
 // lives at a stable, content-addressed path shared across releases.
 const r=await fetch(name.endsWith('.json')?new URL('./assets/'+name+'?v=2',import.meta.url):'./assets/'+name)
 if(!r.ok)throw Error('Missing '+name)
 if(name.endsWith('.json'))return r.json()
 // A static host may serve the .gz as a file or decode it via Content-Encoding.
 // Read preloaded responses directly. Chromium may reject blob() while
 // a large preload is still in flight on a slow connection.
 const data=await r.arrayBuffer()
 const header=new Uint8Array(data)
 if(header[0]!==0x1f||header[1]!==0x8b)return data
 return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export async function loadFace(limit=Infinity,planter=false){
 const meta=await get('model.json')
 if(meta.format!==2)throw Error('Unsupported face data format')
 const buffer=await get(meta.file)
 if(meta.size!==buffer.byteLength)throw Error('Face data size mismatch')
 const textures={}
 await Promise.all(Object.entries(meta.pictures).map(async ([id,p])=>{
   const blob=new Blob([new Uint8Array(buffer,p.offset,p.size)],{type:p.mime||'image/png'})
   const options={colorSpaceConversion:'none',premultiplyAlpha:'none'}
   if(p.width&&Math.max(p.width,p.height)>limit){
     const s=limit/Math.max(p.width,p.height)
     Object.assign(options,{resizeWidth:Math.round(p.width*s),resizeHeight:Math.round(p.height*s),resizeQuality:'high'})
   }
   const src=await createImageBitmap(blob,options)
   const t=new T.Texture(src)
   t.flipY=false
   if(p.name.endsWith('.png'))t.anisotropy=4
   else{t.minFilter=T.LinearFilter;t.generateMipmaps=false}
   t.needsUpdate=true
   textures[id]=t
 }))
 const root=new T.Group(),lipCenter=new T.Vector3(),wet={value:0}
 root.name='FaceTest '+meta.version
 root.scale.setScalar(.00189)
 const toChest={value:new T.Matrix3()},rotation=new T.Matrix4()
 const parts=meta.parts.map(p=>{
   const geom=partGeometry(p,buffer)
   const mesh=new T.Mesh(geom.geometry,material(p,textures[p.tex],wet,planter))
   mesh.name=p.name
   mesh.renderOrder=({Crease:65,Brow:66,LowerLash:67,Eyeliner:68,mouth:18})[p.name.split('.')[0]]??(p.alpha?10:0)
   if(p.hair){
     mesh.userData.hair=p.hair
     mesh.renderOrder=p.alpha?72:1
     if(p.follow!=null){
       geom.geometry.setAttribute('headWeight',new T.BufferAttribute(unpack(buffer,p.follow,p.count,1,1024),1))
       mesh.material.uniforms.toChest=toChest
     }
   }
   mesh.frustumCulled=false
   root.add(mesh)
   return {...geom,p,mesh,keys:Object.keys(p.targets)}
 })
 const inner=parts.find(a=>a.p.name==='Mouth | inner')
 const rim=parts.find(a=>a.p.name==='Mouth | lip rim')
 const pair=rim.p.centerPair,lowerLip=new T.Vector3()
 function setExpression(input){
   if(root.parent)toChest.value.setFromMatrix4(rotation.makeRotationFromQuaternion(root.parent.quaternion)).transpose()
   const pose=expression(input)
   const open=inner.keys.reduce((s,k)=>s+(pose.lips[k]||0),0)>=.055
   for(const {p,mesh,update,keys} of parts){
     const name=p.name,side=name.at(-1),u=mesh.material.uniforms
     // V13 has a real opening, a permanent skin patch and interior. The
     // original fine closed stroke retracts beneath the lips as they part.
     if(!pair){
       if(name==='mouth')mesh.visible=!open
       if(name.startsWith('Mouth | '))mesh.visible=open&&keys.some(k=>pose.lips[k]>.001)
     }
     if(!mesh.visible)continue
     if(p.flush){
       const amount=pose.flush==null?Object.entries(p.flush).reduce((v,[k,x])=>v+(pose.mood[k]||0)*x,0):29*pose.flush
       u.scaleU.value=1+amount
     }
     if(name.startsWith('Crease.'))u.opacity.value=pose.fade[side]
     if(name.startsWith('Iris.'))u.spark.value.fromArray(pose.spark[side])
     update(channel(name,pose))
   }
   if(pair){
     lipCenter.fromBufferAttribute(rim.position,pair[0])
       .lerp(lowerLip.fromBufferAttribute(rim.position,pair[1]),.5)
   }else if(open)lipCenter.fromBufferAttribute(inner.position,(inner.position.count-1)/2)
   else lipCenter.set(0,-379,397)
 }
 setExpression({})
 return {
   root,lipCenter,setExpression,setWetness:value=>wet.value=value,
   dispose(){
     for(const {mesh} of parts){mesh.material.dispose();mesh.geometry.dispose()}
     for(const t of Object.values(textures)){t.dispose();t.image.close()}
   }
 }
}
