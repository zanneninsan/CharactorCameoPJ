// Store contact intervals for just this round, never a raw pointer recording.
export function observations(){
 return {hits:[],radians:0,passes:0,edge:0,fullAt:null}
}
export function observe(g,z,p,dt){
 const o=g.observations
 const last=o.hits.at(-1)
 const side=z==='eye'?Math.sign(p.base?.x??p.x):0
 const start=g.clock-dt
 if(!last||last.press!==g.presses||last.z!==z||last.side!==side){
   o.hits.push({z,side,press:g.presses,start,end:g.clock})
 }else last.end=g.clock

 // Count broad side-to-side passes within one stroke, ignoring micro-jitter.
 if(last?.press!==g.presses){o.edge=0;o.run=0}
 if(Math.abs(p.x)<.48)return
 const edge=Math.sign(p.x)
 if(o.edge===edge){o.edgeAt=g.clock;return}
 if(o.edge){
   o.run=g.clock-o.edgeAt<=.6?o.run+1:0
   o.passes=Math.max(o.passes,o.run)
 }
 o.edge=edge
 o.edgeAt=g.clock
}
export function summarize(g){
 const {hits,radians,passes,fullAt}=g.observations
 const visits={},eyes=new Set()
 let pause=0,resumed='',alternations=0,eyeSide=0,longest=hits[0],tapCount=0
 let previous,strokeStart=0
 const route=[]
 for(const h of hits){
   if(previous?.press!==h.press){
     if(previous&&previous.end-strokeStart<=.18)tapCount++
     strokeStart=h.start
     const gap=previous?h.start-previous.end:0
     if(gap>pause){pause=gap;resumed=h.z}
   }
   if(h.end-h.start>longest.end-longest.start)longest=h
   if(h.z==='eye'&&h.side){
     if(eyeSide&&h.side!==eyeSide)alternations++
     eyeSide=h.side
     eyes.add(h.side)
   }
   visits[h.z]=(visits[h.z]||0)+1
   // Ignore brief flyovers in the narrative, keep every real hit in wet totals.
   if(h.end-h.start>=.075||previous?.press!==h.press||h===hits.at(-1)){
     if(route.at(-1)!==h.z)route.push(h.z)
   }
   previous=h
 }
 if(previous&&previous.end-strokeStart<=.18)tapCount++
 const zones=Object.keys(g.wet).sort((a,b)=>g.wet[b]-g.wet[a])
 const earlyFlowers=fullAt==null?0:g.seeds.filter(s=>['top','back','side'].includes(s.z)&&s.born>=fullAt&&s.born<=fullAt+3).length
 return {hits,zones,route,visits,passes,pause,resumed,tapCount,alternations,eyes:eyes.size,earlyFlowers,
   turns:Math.floor(radians/(2*Math.PI)+1e-8),idle:g.clock-g.lastOn,
   first:hits[0]?.z,last:previous?.z,longest,share:(g.wet.mouth||0)/g.active}
}

// Cumulative counters start at installation. Abandoned rounds are not finishes.
export function progressAfter(previous,key){
 return {plays:previous.plays+1,streak:key==='angry'?previous.streak+1:0}
}
export function feats(g,s,progress){
 return Object.entries({
   wash:s.passes>=4,spin:s.turns>=10,drops:s.alternations>=2,
   almost:Math.floor(g.hair*100)===99,barber:s.earlyFlowers>=3,
   toggle:g.presses>=30,miss:s.zones.length>0&&s.zones.every(z=>['pot','air','sprout'].includes(z)),
   repeat:progress.streak>=3,faith:progress.plays>=100,leave:progress.plays>=500
 }).filter(([,yes])=>yes).map(([key])=>key)
}
