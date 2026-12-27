// Static set behind the real-time 3D stage. Repaint only on resize.
export function room(canvas,ratio=canvas.clientWidth/canvas.clientHeight,ground=.7){
 let seed=76
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)

 const w=canvas.width=Math.round(1100*ratio),h=canvas.height=1100
 const g=canvas.getContext('2d')
 const rect=(x,y,a,b,c)=>{g.fillStyle=c;g.fillRect(x,y,a,b)}
 const oval=(x,y,a,b,t,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,t,0,Math.PI*2);g.fill()}
 function grad(x,y,u,v,...col){
  const l=g.createLinearGradient(x,y,u,v)
  col.forEach((c,i)=>l.addColorStop(i/(col.length-1),c));return l
 }
 function glow(x,y,r,color){
  const b=g.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,color);b.addColorStop(1,color.slice(0,7)+'00')
  rect(x-r,y-r,r*2,r*2,b)
 }
 function poly(points,c){
  g.beginPath();for(const [x,y] of points)g.lineTo(x,y)
  g.closePath();g.fillStyle=c;g.fill()
 }
 function line(x,y,u,v,t,c){g.strokeStyle=c;g.lineWidth=t;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
 const m=w*.5
 const shelf=m+Math.min(238,w*.18),wall=m-Math.min(262,w*.19)
 rect(0,0,w,760,grad(0,0,w,550,'#ffe6b6','#e1bb97','#b17a60','#694449'))
 // Glowing window and a garden beyond the glass
 rect(-80,-40,wall+135,750,grad(0,0,0,600,'#96c8c0','#fffbce','#f3ce81','#789046'))
 for(let i=0;i<500;i++){
   const a=random()*1.6,sz=8+random()*50
   oval(random()*wall,random()*590,sz,sz*(.2+random()*.78),a,['#65945675','#c7d66294','#fffea3ae','#87aa5277','#fffedce0','#6392875e','#bed341a8'][i%7])
 }
 for(let i=0;i<96;i++)glow(wall*random(),random()*570,4+random()*40,'#fffde8ed')
 for(let x=wall+5;x>-80;x-=264){
   rect(x-17,-10,38,670,grad(x-17,0,x+21,0,'#f9e6b9','#bb8866','#efca9d','#966345','#fff6cd'))
   rect(x-15,0,5,680,'#fffbe5')
 }
 for(let j=0;j<2;j++){
   const y=190+j*377
   poly([[-55,y+55],[wall+33,y-29],[wall+33,y+7],[-55,y+92]],grad(0,y-20,0,y+86,'#fffde0','#d59678','#8f5f4e'))
   line(-50,y+53,wall+33,y-30,9,'#fffbd3')
 }
 // Luminous gathered drapes
 for(let j=0;j<7;j++){
   const x=wall-80+j*41
   g.beginPath();g.moveTo(x,-30);g.bezierCurveTo(x-8,180,x+130,350,x-90,540+j*10)
   g.lineTo(x+25,565+j*6);g.bezierCurveTo(x+171,290,x+48,150,x+75,-50)
   g.fillStyle=grad(x-38,80,x+48,80,'#fff8ef88','#e7caca8c','#fffef3db');g.fill()
 }
 // Brushed walnut bookcase
 rect(shelf,-15,w,760,grad(shelf,0,w,420,'#4e3337','#774534','#452b38'))
 for(let row=0;row<3;row++){
   const y=73+row*238
   rect(shelf,y-221,w,221,grad(0,y-214,0,y,'#291c31','#53303a','#985f49'))
   for(let x=shelf+25;x<w+50;){
     if(row===2&&x>w-220)break
     const height=108+random()*92,width=15+random()*31
     const col=['#547277','#b26446','#374355','#c88a61','#927056','#5c584a','#567364','#724247'][Math.floor(random()*8)]
     g.save();g.translate(x,y-4);g.rotate(random()<.12?-.16:0)
     rect(0,-height,width,height,grad(0,0,width,0,'#352336',col,col,'#392936'))
     for(const a of [12,18,height-18,height-13])rect(4,-a,width-8,3,'#f8c07c80')
     if(random()<.56)rect(4,-height+32,width-8,random()*38+12,'#f7d09054')
     g.restore();x+=width+1+random()*4
   }
   rect(shelf-20,y,w,25,grad(0,y,0,y+25,'#d28b5f','#995638','#7c463a','#50333a'))
 }
 rect(shelf-30,-10,53,710,grad(shelf-30,0,shelf+24,0,'#e1a273','#8c553d','#714137','#4f3030'))
 // hanging vines and petals
 function vine(x,y,length,scale){
  let last=[x,y]
  for(let i=0;i<length;i++){
   x+=scale*(Math.sin(i*.72)*19-4)
   y+=scale*(17+random()*16)
   line(...last,x,y,scale*4,'#859341')
   last=[x,y]
   for(const k of [-1,1]){
    const c=['#7d9733','#597241','#a8b345','#98b740','#c1c963'][Math.floor(random()*5)]
    g.save();g.translate(x,y);g.rotate(k*(.5+random()*.85));g.scale(scale,scale)
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-27,13,-16,34,2,56);g.bezierCurveTo(15,34,25,13,0,0)
    g.fillStyle=grad(-14,0,13,40,'#d9dd77',c,'#4d713f');g.fill();line(0,3,0,43,2,'#e2e78e92');g.restore()
   }
  }
 }
 vine(w-50,-52,15,1.13);vine(w-102,-50,9,1.2);vine(10,-25,10,1.32)
 // Defocus the room, keeping the table sharp
 const copy=document.createElement('canvas');copy.width=w;copy.height=h
 copy.getContext('2d').drawImage(canvas,0,0)
 g.filter='blur(5.5px)';g.drawImage(copy,-12,-10,w+24,h+20);g.filter='none'
 const y=630
 rect(0,y,w,h-y,grad(0,y,0,h,'#9a6046','#d99768','#b9724b','#8e4b39','#4b252c'))
 for(let j=0;j<7;j++){
   const z=y+Math.pow(j,1.45)*31
   line(0,z,w,z,3,'#5933356f');line(0,z+3,w,z+3,2,'#fff3c479')
 }
 for(let i=0;i<w*1.4;i++){
   const x=random()*w,z=random()*480+y
   g.beginPath();g.moveTo(x-160,z);g.bezierCurveTo(x-46,z-3,x+14,z+random()*6,x+126,z-1)
   g.strokeStyle=i%2?'#663a3428':'#ffe0a02d';g.lineWidth=.3+random()*2;g.stroke()
 }
 for(let i=0;i<5;i++){
   const x=m-790+i*192
   poly([[x,-20],[x+135,-20],[x+638,1110],[x+386,1110]],grad(x,0,x+570,h,'#ffe6b512','#fff9d426','#fff6ab6b','#fff7cd42'))
 }
 for(let j=0;j<95;j++){
   const x=m+(random()-.67)*1430,z=random()*245+635
   oval(x,z,4+random()*33,random()*3,0,'#fff5ba44')
 }
 glow(wall-104,143,640,'#fffad691');glow(m-70,291,399,'#ffe6cb65')
 rect(0,0,w,h,grad(0,0,0,h,'#3111272f','#ffdaad06','#ffbb6633','#42183479'))
 const W=Math.min(w*.59,1100)
 g.save();g.translate(m,h*ground-13);g.scale(W/910,1)
 g.filter='blur(13px)';oval(68,7,260,55,.03,'#471f28a8');oval(280,39,293,45,.03,'#30162848')
 g.restore()
}
