import assert from 'node:assert/strict'
import {start,species,move,rng} from '../content/static-sites/zannenin/grow/grow.js'
import {summarize,feats,progressAfter} from '../content/static-sites/zannenin/grow/observations.js'
import {review} from '../content/static-sites/zannenin/grow/review.js'
import {oddKeys,oddName,oddHint} from '../content/static-sites/zannenin/grow/oddities.js'
import {chooseLanguage,report} from '../content/static-sites/zannenin/grow/lang.js'
import {compose,resultKey} from '../content/static-sites/zannenin/grow/social/share.js'

const initial={plays:0,streak:0}
function round(events,turns=0,progress=initial){
 const g=start(species('Test'))
 const random=rng(12)
 for(const [part,dt=.1,x=0] of events)move(g,{x,y:1.5,part},dt,Boolean(part),random,random)
 g.observations.radians=turns*2*Math.PI
 const s=summarize(g)
 return {g,s,odd:feats(g,s,progress),rating:review(g,s)}
}
const check=(key,events)=>round(events).odd.includes(key)
const eye=x=>['eye',.12,x]
const sweep=[-.6,.6,-.6,.6,-.6].map(x=>['pot',.2,x])
assert(check('wash',sweep))
assert(!check('wash',sweep.slice(1)))
assert(!check('wash',[...sweep.slice(0,3),[null],...sweep.slice(3)]))
assert(!check('wash',sweep.map(([part,dt,x])=>[part,.8,x])))
assert(check('drops',[eye(.3),eye(-.3),eye(.3)]))
assert(!check('drops',[eye(.3),eye(.3),eye(-.3)]))
assert(!round([['mouth']],9.99).odd.includes('spin'))
assert(round([['mouth']],10).odd.includes('spin'))
assert(check('almost',[['top',1.99]]))
assert(!check('almost',[['top',1.97]]))
assert(!check('almost',[['top',2]]))
assert(check('barber',[['top',5]]))
assert(!check('barber',[['top',2],[null,3],['top',4]]))
const taps=Array.from({length:30},()=>[['pot',.02],[null,.1]]).flat()
assert(!check('toggle',taps.slice(2)))
assert.deepEqual(round(taps,10).odd,['spin','toggle','miss'])
assert(!check('miss',[['sprout'],['nose']]))
let prev=initial
for(let i=1;i<=500;i++){
 prev=progressAfter(prev,i<=3?'angry':'perfect')
 const {odd}=round([['mouth']],0,prev)
 assert.equal(odd.includes('repeat'),i===3)
 assert.equal(odd.includes('faith'),i>=100)
 assert.equal(odd.includes('leave'),i>=500)
}
const bad=round([['mouth'],eye(.3)]),recovery=round([eye(.3),['mouth']])
assert.equal(resultKey(report(bad.g),bad.g),resultKey(report(recovery.g),recovery.g))
assert(bad.rating.stars<recovery.rating.stars)
assert.notEqual(bad.rating.punch,recovery.rating.punch)
const pause=round([['mouth'],[null,2.1],['back']])
assert(Math.abs(pause.s.pause-2.1)<1e-6)
assert.equal(pause.s.resumed,'back')
const zones='mouth top side back eye pot air L R brow cheek nose sprout'.split(' ')
const samples=new Set()
for(const lang of ['ja','en','zh','ko']){
 chooseLanguage(lang)
 for(const key of oddKeys)assert(oddName(key)&&oddHint(key))
 const random=rng(999)
 for(let i=0;i<500;i++){
   const events=Array.from({length:1+i%9},()=>[zones[Math.floor(random()*zones.length)],.02+random(),random()*2-1])
   const {g,s,rating}=round(events)
   const {line,punch,stars,detail,verdict}=rating
   assert(stars>=1&&stars<=5)
   const body=[line,punch,...detail,verdict].join(' ')
   assert(!/undefined|NaN|Infinity/.test(body))
   assert.deepEqual(rating,review(g,s))
   const out=report(g)
   assert.notEqual(resultKey(out,g),'home')
   const text=compose({...out,review:rating,text:[out.headline,'★ '+line+' '+punch,out.summary,'#grow'].join('\n')},g,lang).text
   assert(text.includes('★')&&text.includes('#grow'))
   if(lang==='ja')samples.add(body.replace(/[\d.]+/g,'#'))
 }
}
assert(samples.size>=200)
console.log('PASS 10 oddities, boundaries, order, 2000 reviews in 4 languages, distinct JP texts ignoring numbers:',samples.size+'/500')
