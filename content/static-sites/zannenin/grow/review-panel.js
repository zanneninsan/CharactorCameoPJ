import {icon} from './icons.js'
import {labels} from './grow.js'
import {local as L,t} from './lang.js'
import {oddName} from './oddities.js'

const stamp=n=>n>0&&n<.01?Math.max(1,Math.round(n*1000))+'ms':n.toFixed(2).replace(/0$/,'')+L('秒','s','秒','초')
const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n)
const byline=()=>L('教祖のレビュー','Guru review','教主点评','교주님 후기')
const make=(tag,txt)=>{
 const el=document.createElement(tag)
 if(txt!=null)el.textContent=txt
 return el
}
function createPanel(){
 const dialog=make('dialog')
 dialog.id='grow-review'
 dialog.setAttribute('aria-labelledby','review-name')
 dialog.innerHTML=`<header><h2 id="review-name"></h2><button type="button" autofocus>${icon('close')}</button></header>
 <article tabindex="0"></article>`
 document.body.append(dialog)
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
 })
 return dialog
}
export function showReview(out,g,s,earned){
 const review=out.review
 const button=document.getElementById('read-review')
 const ribbon=byline()+(earned.length?' · NEW '+(earned.length===1?oddName(earned[0]):'×'+earned.length):'')
 button.replaceChildren(make('b',stars(review.stars)),make('span',ribbon))
 button.insertAdjacentHTML('beforeend','<i aria-hidden="true">›</i>')
 button.setAttribute('aria-label',[byline(),review.stars+'/5',...earned.map(oddName)].join(' '))
 button.onclick=()=>{
  const dialog=document.getElementById('grow-review')||createPanel()
  dialog.querySelector('button').setAttribute('aria-label',L('閉じる','Close','关闭','닫기'))
  dialog.querySelector('h2').textContent=byline()
  const story=dialog.querySelector('article')
  const score=make('div')
  score.append(make('b',stars(review.stars)),make('span',review.verdict))
  const who=g.spec.display??g.spec.name
  story.replaceChildren(make('h3',L(who+'さんのお世話','Care by '+who,who+'的照料',who+' 님의 돌봄')),score,
   make('p',review.line+' '+review.punch))
  if(review.detail.length)story.append(make('p',review.detail.join(' ')))
  if(earned.length)story.append(make('aside',L('奇行実績','Oddities','怪举成就','기행 업적')+'  ✦  '+earned.map(oddName).join(' · ')))
  story.append(make('h4',L('水やりの記録','Watering log','浇水记录','물 주기 기록')))
  const stats=make('section')
  const ml=Math.max(1,Math.round(g.active*364))
  const mouth=out.sip
  for(const [key,value] of [[L('給水','Pours','浇水','물 주기'),g.presses],[L('総量','Total','总量','총량'),ml+'mL'],
    [L('口に届いた量','Drank','喝到','마신 양'),mouth+'mL'],[L('回転','Spins','转圈','회전'),s.turns]]){
    const cell=make('span',key)
    cell.append(make('b',value))
    stats.append(cell)
  }
  story.append(stats,make('small',out.summary))
  story.append(make('h4',L('開始時刻・場所・長さ','Start · Target · Duration','开始时间・位置・时长','시작 · 위치 · 시간')))
  const trail=make('ol')
  const row=(at,part,time,gap)=>{
   const entry=make('li')
   if(gap)entry.className='gap'
   entry.append(make('time',stamp(at)),make('span',part),make('b',stamp(time)))
   trail.append(entry)
  }
  let prev=0
  for(const h of s.hits){
   if(h.start-prev>=.1)row(prev,L('ひと休み','Pause','暂停','휴식'),h.start-prev,true)
   const part=h.side<0?L('画面左の目','Eye on left','画面左眼','화면 왼쪽 눈'):h.side>0?L('画面右の目','Eye on right','画面右眼','화면 오른쪽 눈'):t(labels[h.z])
   row(h.start,part,h.end-h.start)
   prev=h.end
  }
  if(s.idle>=.1)row(prev,L('見守り','Waiting','等待','대기'),s.idle,true)
  story.append(trail)
  dialog.showModal()
  story.scrollTop=0
 }
}
