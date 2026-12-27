const cap=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
// L is the character's left, screen right. Only a deliberate wink splits lids.
export function drive(input,side){
 const o=input,s=side==='L'?1:-1
 const x=cap((o.x||0)-s*(o.focus||0),-1,1),y=cap(o.y||0,-1,1)
 const j=o.wink===side?1:cap(o.smile||0),b=j+(1-j)*cap(o.blink||0)
 const sparkX=s*cap(47*(o.sparkX||0)-23*.85*x,-58,58)
 const sparkY=cap(23*(o.sparkY||0)-.85*(12*y+36*b),-53,24)
 const size=cap(1+.26*(o.sparkSize||0)-.38*.85*b,.46,1.14)
 return {x,y,upper:cap(o.upper||0,-1,1),lower:cap(o.lower||0),b,j,sparkX,sparkY,size,
   brow:cap(o[side]?.brow??o.brow??0,-1,1),tilt:cap(o[side]?.tilt??o.tilt??0,-1,1)}
}
