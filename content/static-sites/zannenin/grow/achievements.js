import {results} from './social/config.js?v=2'
import {t,local} from './lang.js'
import {icon} from './icons.js'
import {oddKeys,oddName,oddHint,oddIcon} from './oddities.js'
import {progressAfter,feats} from './observations.js'

// Keep the same keys as the share cards, including sprout (partial hair growth).
const titles={
 perfect:'お世話完了',angry:'教祖ご立腹',bloom:'収穫完了',
 lily:'月灯りの百合',curse:'三度見草',deputy:'ジョウロネコ',
 tickle:'くすぐり',giggle:'大笑い',shy:'照れ顔',tears:'泣き顔',chill:'びっくり',suspicion:'疑いの目',sneeze:'くしゃみ'
}
function name(key){
 if(key==='sprout')return local('育毛途中','Half-grown','生发中','발모 중')
 if(key==='hair')return local('発毛成功','Full hair','生发成功','발모 성공')
 return t(titles[key])
}
const secrets=['lily','curse','deputy']
function hint(key){
 switch(key){
  case 'perfect':return local('お水は一口でも十分。口だけを狙ってみよう。','One sip will do. Aim only at her mouth.','一小口就够了。只给嘴巴浇水。','한 모금이면 충분해요. 입에만 물을 주세요.')
  case 'angry':return local('お口より少し上。目に一滴だけ。','A little higher. Just one drop in the eye.','往上一点。只给眼睛滴一滴水。','입보다 조금 위, 눈에 딱 한 방울만.')
  case 'bloom':return local('植木鉢の土に水をあげて、あなたの花を咲かせよう。','Water the soil in the pot to grow a flower of your own.','给花盆里的土浇水，开出你的花。','화분의 흙에 물을 줘서 내 꽃을 피워 보세요.')
  case 'sprout':return local('頭にちょっとだけ。髪が伸びきる前に終了しよう。','Water the scalp briefly. Finish before the hair reaches 100%.','给头顶浇一点，在头发长到100%之前结束。','머리에 살짝만. 머리카락이 다 자라기 전에 끝내세요.')
  case 'hair':return local('頭に注いで、発毛率100％でストップ。花が咲く前に！','Stop at 100% hair growth, before the first flower blooms!','给头顶浇水，生发率到100%就停。别等到开花！','발모율 100%에서 멈추세요. 꽃이 피기 전에요!')
  case 'lily':case 'curse':case 'deputy':
   return local('鉢の双葉に水をあげよう。何が育つかは毎回3種類から抽選。','Water the two little leaves. Each round picks one of three surprises.','给花盆里的小芽浇水。每局随机长出三种之一。','화분의 떡잎에 물을 주세요. 매번 세 가지 중 하나가 자라요.')
  case 'sneeze':return local('鼻先を狙おう。くしゃみが出たらそこでストップ。','Aim at her nose and stop when she sneezes.','对准鼻尖，打喷嚏就停。','코끝을 노리세요. 재채기가 나오면 멈추세요.')
  case 'suspicion':case 'chill':case 'tears':
   return local('おでこに何度か水をかけてみよう。最後の表情が記録されるよ。','Try a few drops on her forehead. The last expression counts.','试着给额头浇几次水。只记录最后的表情。','이마에 여러 번 물을 줘 보세요. 마지막 표정이 기록돼요.')
  default:return local('ほっぺを何度かくすぐろう。最後の表情が記録されるよ。','Tickle her cheeks a few times. The last expression counts.','试着挠几次脸颊。只记录最后的表情。','볼을 몇 번 간질여 보세요. 마지막 표정이 기록돼요.')
 }
}

// One item per ending. Simultaneous tabs cannot overwrite unrelated stamps.
const prefix='zannenin.grow.achievement.'
const progressKey=prefix+'progress'
const allKeys=[...results,...oddKeys]
function today(){
 const date=new Date()
 const pad=n=>String(n).padStart(2,'0')
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())
}
export function installAchievements(){
 const intro=document.getElementById('achievements')
 const end=document.getElementById('achievements-end')
 const stamps=new Map()
 let dialog,selected,current,fresh=false,temporary=false
 let progress={plays:0,streak:0},newOdd=[]
 const count=keys=>keys.filter(k=>stamps.has(k)).length+' / '+keys.length
 const group=()=>oddKeys.includes(selected)?oddKeys:results

 function read(){
  for(const key of allKeys){
   try{
    const value=localStorage.getItem(prefix+key)
    if(/^\d{4}-\d{2}-\d{2}$/.test(value))stamps.set(key,value)
    else if(!temporary)stamps.delete(key)
   }catch{temporary=true;break}
  }
 }
 function loadProgress(){
  if(temporary)return
  try{
   const data=JSON.parse(localStorage.getItem(progressKey))
   if(data&&Number.isSafeInteger(data.plays)&&data.plays>=0&&Number.isSafeInteger(data.streak)&&data.streak>=0&&data.streak<=data.plays)progress=data
  }catch{}
 }
 function record(key,game,stats){
  if(!results.includes(key))return []
  read()
  loadProgress()
  progress=progressAfter(progress,key)
  try{localStorage.setItem(progressKey,JSON.stringify(progress))}catch{temporary=true}
  current=key
  newOdd=feats(game,stats,progress).filter(k=>!stamps.has(k))
  fresh=!stamps.has(key)||newOdd.length>0
  const date=today()
  for(const k of [key,...newOdd]){
   if(stamps.has(k))continue
   stamps.set(k,date)
   try{localStorage.setItem(prefix+k,date)}catch{temporary=true}
  }
  refresh()
  return newOdd
 }
 const title=()=>local('実績','Achievements','成就','업적')
 function refresh(){
  for(const button of [intro,end]){
   const isNew=button===end&&fresh
   const label=local('実績','Awards','成就','업적')
   button.innerHTML=icon('cup')+'<span>'+label+'<b>'+count(allKeys)+'</b></span>'+(isNew?'<em>NEW</em>':'')
   button.setAttribute('aria-label',title()+' '+count(allKeys)+(isNew?' NEW':''))
  }
  if(dialog?.open)draw()
 }
 function createDialog(){
  dialog=document.createElement('dialog')
  dialog.id='grow-album'
  dialog.setAttribute('aria-labelledby','album-title')
  dialog.innerHTML=`
    <header>${icon('cup')}<h2 id="album-title"></h2><strong></strong><button autofocus type="button">${icon('close')}</button></header>
    <div class="album-groups"><button type="button"></button><button type="button"></button></div>
    <div class="stamp-grid"></div>
    <footer><div role="status"></div><small></small></footer>`
  document.body.append(dialog)
  dialog.querySelector('header button').onclick=()=>dialog.close()
  dialog.addEventListener('click',event=>{
   if(event.target!==dialog)return
   const r=dialog.getBoundingClientRect()
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close()
  })
  const grid=dialog.querySelector('.stamp-grid')
  const tabs=dialog.querySelectorAll('.album-groups button')
  for(const [i,keys] of [results,oddKeys].entries()){
   tabs[i].onclick=()=>{
    selected=keys===oddKeys&&newOdd.length?newOdd[0]:keys.find(k=>!stamps.has(k))||keys[0]
    draw()
    reveal()
   }
  }
  for(const key of allKeys){
   const button=document.createElement('button')
   button.type='button'
   button.dataset.ending=key
   button.onclick=()=>select(key)
   grid.append(button)
  }
 }
 function itemName(key){
  if(oddKeys.includes(key))return stamps.has(key)?oddName(key):'???'
  return !stamps.has(key)&&secrets.includes(key)?'???':name(key)
 }
 function select(key){
  selected=key
  const date=stamps.get(key)
  for(const tile of dialog.querySelectorAll('[data-ending]')){
   tile.setAttribute('aria-pressed',String(tile.dataset.ending===key))
  }
  const detail=dialog.querySelector('[role=status]')
  const label=date?local('初達成','First earned','首次达成','첫 달성')+' '+date.replaceAll('-','.')
   :local('ヒント','Hint','提示','힌트')
  const message=oddKeys.includes(key)?oddHint(key):hint(key)
  detail.innerHTML='<b>'+itemName(key)+'</b><span>'+label+'</span><p>'+message+'</p>'
 }
 function draw(){
  const keys=group(),odd=keys===oddKeys
  const total=allKeys.every(k=>stamps.has(k))
  const tabs=dialog.querySelectorAll('.album-groups button')
  tabs[0].textContent=local('結末','Endings','结局','결말')+' '+count(results)
  tabs[1].textContent=local('奇行','Oddities','怪举','기행')+' '+count(oddKeys)
  tabs[0].setAttribute('aria-pressed',String(!odd))
  tabs[1].setAttribute('aria-pressed',String(odd))
  dialog.querySelector('h2').textContent=total?local('全実績達成！','All collected!','全部达成！','모두 달성!'):title()
  dialog.querySelector('header strong').textContent=count(allKeys)
  dialog.querySelector('header button').setAttribute('aria-label',local('閉じる','Close','关闭','닫기'))
  dialog.querySelector('small').textContent=temporary
   ?local('保存できないため、このページを閉じるまでの記録です','Storage unavailable. Progress lasts until you leave this page.','无法保存，离开此页面后记录将丢失。','저장할 수 없어 페이지를 닫으면 기록이 사라져요.')
   :local('1回につき1つの結末をこのブラウザに保存','One ending per round. Saved in this browser.','每局记录一个结局，保存在此浏览器中。','한 판에 결말 하나씩, 이 브라우저에 저장돼요.')
  if(odd&&!temporary)dialog.querySelector('small').textContent=local('通算お世話','Rounds','总局数','총 판수')+' '+progress.plays+'  ·  '+local('連続ご立腹','Angry streak','连续生气','연속 분노')+' '+progress.streak
  for(const tile of dialog.querySelectorAll('[data-ending]')){
   const key=tile.dataset.ending
   tile.hidden=!keys.includes(key)
   if(tile.hidden)continue
   const i=keys.indexOf(key)
   const done=stamps.has(key)
   const no=String(i+1).padStart(2,'0')
   const status=done?local('達成','Earned','已达成','달성'):local('未達成','Locked','未达成','미달성')
   tile.classList.toggle('earned',done)
   tile.classList.toggle('odd',odd)
   tile.classList.toggle('just-earned',newOdd.includes(key))
   tile.setAttribute('aria-label',no+' '+itemName(key)+' '+status)
   tile.innerHTML='<sup>'+no+'</sup><span>'+icon(done?oddIcon[key]||'star':'lock')+'</span><b>'+itemName(key)+'</b>'
   if(done&&!odd){
    // Use the portrait half of the existing result card only when opening the album.
    const image=new Image()
    image.alt=''
    image.loading='lazy'
    image.onerror=()=>image.remove()
    image.src='./social/ja-'+key+'.jpg'
    tile.querySelector('span').append(image)
   }
   if(done){
    tile.insertAdjacentHTML('beforeend','<i>'+icon('check')+'</i>')
   }
  }
  select(selected)
 }
 function open(key){
  read()
  loadProgress()
  if(!dialog)createDialog()
  selected=key||results.find(k=>!stamps.has(k))||results[0]
  draw()
  dialog.showModal()
  reveal()
 }
 function reveal(){
  const grid=dialog.querySelector('.stamp-grid')
  grid.scrollTop=0
  grid.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'})
 }
 intro.onclick=()=>{newOdd=[];open()}
 end.onclick=()=>{
  fresh=false
  refresh()
  open(newOdd[0]||current)
 }
 function sync(){read();loadProgress();refresh()}
 window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))sync()})
 window.addEventListener('pageshow',e=>{if(e.persisted)sync()})
 read()
 return {record,refresh}
}
