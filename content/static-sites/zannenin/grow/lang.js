import {strings} from './strings.js'
import {reaction as originalReaction, report as originalReport, labels, haunted, clean, species, chars} from './grow.js'

const codes=['ja','en','zh','ko']
const pref='zannenin.grow.language'
export let lang='ja'
function code(v){
 const k=v?.toLowerCase().split(/[-_]/)[0]
 return codes.includes(k)?k:undefined
}
export function chooseLanguage(value){
 lang=code(value)||'ja'
}
export function initLanguage(){
 let saved
 try{saved=localStorage.getItem(pref)}catch{}
 const requested=new URLSearchParams(location.search).get('lang')
 const result=location.pathname.match(/\/r-(ja|en|zh|ko)-[a-z]+\.html$/)?.[1]
 chooseLanguage(code(requested)||result||code(saved)||Array.from(navigator.languages||[navigator.language],code).find(Boolean))
}
export function rememberLanguage(value){
 chooseLanguage(value)
 try{localStorage.setItem(pref,lang)}catch{}
 const u=new URL(location.href)
 if(u.searchParams.has('lang')||/\/r-(ja|en|zh|ko)-[a-z]+\.html$/.test(u.pathname)){
   u.searchParams.set('lang',lang)
   history.replaceState(history.state,'',u)
 }
}
export const local=(ja,en,zh,ko)=>[ja,en,zh,ko][codes.indexOf(lang)]
export function t(key,args){
 const template=lang==='ja'?key:strings[key]?.[codes.indexOf(lang)-1]??key
 return args?template.replace(/\{(\w+)\}/g,(_,k)=>args[k]):template
}
export const title=()=>local('教祖に<span>水</span>を<br>やるだけ<span class="dot">。</span>','Just <span>Water</span> <br>the Guru<span class="dot">.</span>','只要给教主<br><span>浇水</span><span class="dot">。</span>','교주님께 <br><span>물</span>만 주세요<span class="dot">.</span>')
export const font=()=>local('"Meiryo","Hiragino Kaku Gothic ProN",sans-serif','"Segoe UI",Arial,sans-serif','"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif','"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif')
export const quoted=s=>local('「'+s+'」','“'+s+'”','“'+s+'”','“'+s+'”')
export const countUnit=n=>lang==='en'&&n===1?'bloom':t('人')
export function player(input,hue){
 // Keep the Japanese seed even for an empty name, so changing language never rerolls the plant.
 const s=species(clean(input),hue)
 const guest=!input.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim()
 s.display=guest?t('名無し'):s.name
 s.mark=chars(s.display).slice(0,2).join('')
 s.cultivar=s.display+t(s.cultivar.slice(s.name.length))
 return s
}
export function reaction(g){
 if(lang==='ja')return originalReaction(g)
 if(haunted(g)){
   const who=g.spec.display??g.spec.name
   return local('',who+', your turn to close your eyes.',who+'，这次轮到你闭眼了。',who+' 님, 이번엔 당신이 눈을 감아요.')
 }
 return t(originalReaction(g))
}
function quoteText(q){
 const time=q.match(/^最後の([\d.]+)秒、見てただけですよね。$/)?.[1]
 if(time)return local(q,'You just watched for the last '+time+' seconds, didn’t you?','最后那'+time+'秒，你光看着了吧？','마지막 '+time+'초는 그냥 보고만 계셨죠?')
 const taps=q.match(/^(\d+)回も小分けにする意味、あります？$/)?.[1]
 if(taps)return local(q,'Did we really need '+taps+' separate pours?','有必要分'+taps+'次浇吗？','꼭 '+taps+'번이나 나눠서 줘야 했나요?')
 return t(q)
}
const mlOf=s=>Math.max(1,Math.round(s*364))
export function report(g){
 const r=originalReport(g)
 if(lang==='ja')return r
 const {n,sip,sec,ml,angry,perfect,percent}=r
 const name=g.spec.display??g.spec.name
 const person=lang==='ko'?name+' 님':name
 const where=t(r.where),quote=quoteText(r.quote)
 let ending=t(r.ending),summary
 const discovery=t(r.discovery),faceName=t(r.faceName)
 if(discovery){
   const dose=mlOf(g.wet.sprout)
   const fled=g.sprout.kind==='curse'
   const others=!n?'':local('',fled?' · Escaped: '+n:' · Blooms: '+n,fled?' · 另有'+n+'人全部逃走':' · 另有'+n+'人开花',fled?' · '+n+'명 전원 도망':' · 추가 개화 '+n+'명')
   summary=local('','Sprout: '+dose+' mL · Grew '+discovery,'幼苗喝了'+dose+' mL，长出了'+discovery,'새싹에 '+dose+'mL · '+discovery+' 성장')+others
 }else if(percent){
   const dose=mlOf((g.wet.top||0)+(g.wet.back||0)+(g.wet.side||0))
   if(percent!==100)ending=local('','stopped the guru’s hair growth at '+percent+'%.','让教主的头发停在了'+percent+'%。','교주님의 머리카락을 '+percent+'%까지만 길렀어요.')
   summary=local('','Head: '+dose+' mL · Drank: '+sip+' mL','头部浇水 '+dose+' mL · 喝到 '+sip+' mL','머리에 '+dose+'mL · 마신 물 '+sip+'mL')
 }else if(faceName){
   const part=t(labels[g.face.z]),k=g.seen.size
   summary=local('',part+' · '+faceName+' · Expressions: '+k+' · Drank: '+sip+' mL',part+' · '+faceName+' · 解锁'+k+'种表情 · 喝到 '+sip+' mL',part+' · '+faceName+' · 표정 '+k+'종 · 마신 물 '+sip+'mL')
 }else if(perfect){
   summary=local('','0 blooms · 100% on target · Drank: '+sip+' mL','开花 0 人 · 喂水成功率 100% · 喝到 '+sip+' mL','개화 0명 · 급수 성공률 100% · 마신 물 '+sip+'mL')
 }else if(angry){
   const eye=mlOf(g.wet.eye)
   summary=local('','Blooms: '+n+' · Eyes: '+eye+' mL · Drank: '+sip+' mL','开花 '+n+' 人 · 眼睛 '+eye+' mL · 喝到 '+sip+' mL','개화 '+n+'명 · 눈에 '+eye+'mL · 마신 물 '+sip+'mL')
 }else{
   summary=local('',where+' · '+sec+' s · Drank '+sip+' of '+ml+' mL',where+' · '+sec+' 秒 · 共浇水 '+ml+' mL，喝到 '+sip+' mL',where+'에 '+sec+'초 · 총 '+ml+'mL 중 '+sip+'mL 마심')
 }
 const byline=person+local('','','','이')
 const headline=n&&!discovery?local('',n===1?name+' bloomed!':n+' copies of '+name+' bloomed!','开出了'+n+'个'+name+'！',person+' '+n+'명이 피어났어요!'):byline+(lang==='zh'?'':' ')+ending
 const text=[headline,quoted(quote),summary,t('#教祖に水をやるだけ')].join('\n')
 return {...r,where,person,ending,headline,summary,quote,text,...(discovery?{discovery}:{}),...(faceName?{faceName}:{})}
}
