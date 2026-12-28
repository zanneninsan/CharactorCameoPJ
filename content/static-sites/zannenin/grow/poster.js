import {report,local,lang,t,quoted,font} from './lang.js'
import {room} from './room.js'
export function certificate(c,scene,g,img,review){
 const out=report(g)
 const ctx=c.getContext('2d')
 c.width=1080;c.height=1350
 const ink='#153d33',paper='#fff9e9',yellow='#ffdc57'
 const rect=(x,y,w,h,r,col,border,width=4)=>{
   ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=col;ctx.fill()
   if(border){ctx.strokeStyle=border;ctx.lineWidth=width;ctx.stroke()}
 }
 const text=(s,x,y,sz,max,col=ink,align='left',weight=900)=>{
   const family=' '+font()
   ctx.font=weight+' '+sz+'px'+family
   const k=Math.min(1,max/Math.max(1,ctx.measureText(s).width))
   ctx.font=weight+' '+Math.max(18,sz*k)+'px'+family
   ctx.fillStyle=col;ctx.textAlign=align;ctx.textBaseline='middle'
   ctx.fillText(s,x,y,max)
 }
 // Fixed aspect for a saved observation sheet, even after rotating a phone.
 const back=document.createElement('canvas')

 room(back,1340/1210,.855)
 rect(0,0,1080,1350,0,ink)
 rect(12,12,1056,1326,38,paper)
 rect(27,27,1026,1296,29,paper,ink,3)
 const kind=out.discovery?'双葉観察記録':out.percent?'育毛記録':out.faceName?'表情観察記録':!out.n?'給水記録':'新種観察記録'
 text(t('満足園芸部')+(lang==='ja'?'　／　':' / ')+t(kind),62,81,33,660)
 text('No. '+g.spec.number,1016,81,34,300,ink,'right')
 ctx.save()
 rect(49,126,982,810,24,'#e4bb98')
 ctx.clip()
 ctx.drawImage(back,0,126,1080,911)
 ctx.drawImage(scene,78,114,924,834)
 ctx.restore()
 rect(49,126,982,810,24,'transparent',ink,5)
 const badge=out.discovery||(!out.n?(g.spec.display??g.spec.name):g.spec.cultivar)
 rect(70,150,Math.min(597,156+badge.length*34),77,40,paper,ink)
 ctx.save();ctx.beginPath();ctx.arc(114,188,30,0,7);ctx.clip()
 ctx.drawImage(img,84,158,60,60);ctx.restore()
 text(badge,158,192,32,Math.min(480,43+badge.length*34))
 // The evacuated side of the photo stays empty except for the tally.
 if(g.sprout?.kind==='curse'&&out.n){
   ctx.save();ctx.translate(244,516);ctx.rotate(-.176)
   rect(-122,-72,244,144,14,'#641421e8','#ffdfb4',6)
   ctx.strokeStyle='#ffdfb4';ctx.lineWidth=2;ctx.strokeRect(-112,-62,224,124)
   text(out.n+local('人','','人','명'),0,-30,37,180,'#ffdfb4','center')
   text(t('全員逃走'),0,23,49,207,'#fff7e6','center')
   ctx.restore()
 }
 ctx.save()
 if(out.percent){ctx.translate(892,232);ctx.scale(.84,.84)}
 else ctx.translate(888,820)
 ctx.rotate(-.125)
 rect(-117,-84,234,165,30,yellow,ink,6)
 text(t(out.discovery?'双葉図鑑':out.percent?'発 毛 率':out.faceName?'見た表情':!out.n?'開 花 数':'繁 殖 数'),0,-45,27,190,ink,'center')
 text(out.discovery?out.number+' / 03':out.percent?out.percent+' %':out.faceName?g.seen.size+local(' 種','',' 种',' 종'):out.n+local(' 人','',' 人',' 명'),0,21,76,196,ink,'center')
 ctx.restore()
 if(!out.n||out.discovery){
   text(out.person+local('は、','','','이'),540,967,38,938,ink,'center')
   text(out.ending,540,1030,71,946,ink,'center')
 }else text(out.headline,540,1010,82,946,ink,'center')
 const tag=t('#教祖に水をやるだけ')
 if(review){
   const stars='★'.repeat(review.stars)+'☆'.repeat(5-review.stars)
   const title=local('教祖のレビュー','Guru review','教主点评','교주님 후기')
   rect(53,1075,974,188,23,'#e0f0d5')
   text(title,88,1112,34,305)
   text(stars,528,1110,44,260,'#a34c13','center')
   text(review.verdict,993,1112,31,302,'#8e3823','right')
   text(review.line,540,1169,43,924,ink,'center')
   text(review.punch,540,1223,43,924,ink,'center')
   text(tag,540,1292,29,910,ink,'center')
   out.review=review
   out.text=[out.headline,stars+' '+quoted(review.line+' '+review.punch),out.summary,tag].join('\n')
 }else{
   rect(58,1074,964,93,22,'#e0f0d5')
   text(quoted(out.quote),540,1120,40,910,ink,'center',700)
   text(out.summary,540,1218,31,920,ink,'center',700)
   text(tag,540,1281,31,910,'#a1483c','center')
 }
 c.setAttribute('aria-label',out.text)
 return out
}
