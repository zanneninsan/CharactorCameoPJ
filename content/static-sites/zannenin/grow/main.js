import {installAudio} from './voice.js'
import {reaction as voiceReaction,report as voiceReport} from './grow.js'
import {setupShare,resultKey} from './social/share.js?v=2'
import {installAchievements} from './achievements.js'
import {summarize} from './observations.js'
import {review} from './review.js'
import {showReview} from './review-panel.js'
import {icon} from './icons.js'
import {createStage} from './scene.js?v=2'
import {LIMIT,hairPercent,scalp,start,move,clamp,haunted,allFled,escapeTail} from './grow.js'
import {badge,photoHue} from './flowers.js'
import {certificate} from './poster.js?v=3'
import {lang,t,initLanguage,rememberLanguage,player,reaction,report,countUnit,title,font} from './lang.js'
const $=id=>document.getElementById(id)
// The separate update script can recover an outdated page before setup begins.
if(window.growUpdate)await window.growUpdate.boot
const root=$('app')
const bloom='<svg viewBox="0 0 48 48" aria-hidden="true">'+Array.from({length:7},(_,i)=>'<ellipse cx="24" cy="12" rx="7.3" ry="11" fill="#ffda56" transform="rotate('+i*360/7+' 24 24)"/>').join('')+'<circle cx="24" cy="24" r="8.5" fill="#fffdf3"/><circle cx="24" cy="24" r="4" fill="#da7448"/></svg>'
root.innerHTML=`
<section id="field"><canvas id="back"></canvas><canvas id="world" aria-label="右ドラッグか横スワイプで鉢を回転。左ボタンか長押しで水やり"></canvas></section>
<button id="front" type="button" hidden aria-label="鉢を正面に戻す">${icon('redo')} 正面</button>
<div id="intro">
 <div class="langbox">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><ellipse cx="12" cy="12" rx="4.6" ry="9.6"/><path d="M3 9h18M3 15h18"/></svg>
   <select id="lang" aria-label="言語"><option value="ja" lang="ja">日本語</option><option value="en" lang="en">English</option><option value="zh" lang="zh-Hans">简体中文</option><option value="ko" lang="ko">한국어</option></select>
 </div>
 <div class="greeting"><b>残念院さん</b>お水を一口、いただける？</div>
 <form id="form" class="paper">
  <div class="brand">${bloom} <b class="club">満足園芸部</b> <i></i> <span id="duration">12秒のお世話</span></div>
  <h1>教祖に<span>水</span>を<br>やるだけ<span class="dot">。</span></h1>
  <div class="user">
    <button type="button" id="portrait" aria-label="アイコン画像を選ぶ"><span id="mark"></span><b>＋</b></button>
    <div class="namefield">
     <label for="name">あなたの名前</label>
     <input id="name" placeholder="名無し" type="text" autocomplete="off" maxlength="32" enterkeyhint="go">
     <div class="subrow"><button type="button" id="browse">アイコンを選ぶ（任意）</button><button type="button" id="clear" hidden>外す</button></div>
     <input type="file" id="image" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
    </div>
  </div>
  <small id="privacy" role="status">画像はこの端末の中だけで使います</small>
  <div class="grow-actions">
   <button type="submit" id="begin" class="primary" disabled></button>
   <button type="button" class="open-album" aria-haspopup="dialog" id="achievements"></button>
  </div>
 </form>
</div>
<div id="play" hidden>
  <div class="hud"><div id="time"><div id="bar"></div><b id="sec">12.0 秒</b></div><div class="num">${bloom}<b id="count">0</b><span id="unit">人</span></div></div>
  <div id="controls"><button type="button" id="sound" aria-label="すべての音"></button><button id="finish">収穫する</button></div>
  <div id="lines"><span id="speaker">残念院さん</span><div id="say" aria-live="polite"></div><p id="hint"></p></div>
</div>
<section id="end" hidden>
 <canvas id="card" role="img"></canvas>
 <div id="menu" class="paper">
  <div class="brand">${bloom} <b class="club">満足園芸部</b> <i></i> <span id="endKind"></span></div>
  <h2 id="headline"></h2>
  <button type="button" id="read-review" aria-haspopup="dialog"></button>
  <button class="primary" id="save">${icon('save')} 観察記録を画像保存</button>
  <div class="pair"><button id="share">${icon('share')} シェア</button><a id="post" target="_blank" rel="noreferrer noopener">${icon('x')} 投稿画面へ</a></div>
  <small>Xに画像を付ける場合は、保存した画像を選んでください</small>
  <div class="grow-actions">
   <button id="again"></button>
   <button type="button" class="open-album" aria-haspopup="dialog" id="achievements-end"></button>
  </div>
  <div id="menuFooter"><button id="change">名前・アイコンを変える</button></div>
 </div>
</section>
<div id="toast" hidden role="status"></div>
<div id="boot" role="status"></div>`
let mode='intro',stage,photo,hue,spec,img,game,point,controller=null,stamp,timer,paused,loading=false,lastClock=0
let resumeText='',session=0
let resumeCount=0
const audio=installAudio()
const album=installAchievements()
let closing=null
function flash(message){
 clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=message
 timer=setTimeout(()=>$('toast').hidden=true,3000)
}
function update(){
 spec=player($('name').value,hue);img=badge(spec,photo)
 $('mark').replaceChildren(img)
 $('clear').hidden=!photo
 $('browse').textContent=t(photo?'画像を替える':'アイコンを選ぶ（任意）')
}
$('name').oninput=update
$('browse').onclick=$('portrait').onclick=()=>$('image').click()
$('clear').onclick=()=>{photo?.close();photo=null;hue=undefined;$('image').value='';update()}
$('image').onchange=async()=>{
 const f=$('image').files?.[0];if(!f||loading)return
 loading=true;$('begin').disabled=true
 for(const id of ['clear','browse','portrait'])$(id).disabled=true
 try{
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(f.type)||f.size>20*1024*1024)throw Error()
  const pic=await createImageBitmap(f)
  if(!pic.width||!pic.height)throw Error()
  const next=photoHue(pic)
  photo?.close();photo=pic;hue=next;update()
 }catch{flash(t('20MB以内のPNG、JPEG、WebP、GIFを選んでください。'))}
 finally{
  loading=false;$('begin').disabled=!stage;$('image').value=''
  for(const id of ['clear','browse','portrait'])$(id).disabled=false
 }
}
function view(m){
 if(m!=='end'){
   $('read-review').onclick=null
   document.querySelector('#grow-review article')?.replaceChildren()
 }
 mode=m;root.dataset.mode=m
 window.growUpdate?.sync()
 $('front').hidden=m==='end'||yaw===0
 for(const id of ['intro','play','end'])$(id).hidden=m!==id
}
function begin(){
 if(loading||!stage)return
 clearGesture()
 if(mode==='end')setAngle(0)
 session++
 view('play');controller=null;paused=false;game=start(spec);point={x:0,y:2.79}
 stage.change('play',spec,img);stamp=performance.now();lastClock=0
 hint(matchMedia('(pointer:coarse)').matches)
 const greeting=resumeText||'お水を一口、いただける？'
 $('say').textContent=t(greeting,{n:resumeCount})
 audio.begin(greeting)
 $('speaker').textContent=t('残念院さん')
 $('finish').textContent=t('もどる')
 gauge()
 stage.draw(0,game,point,false)
}
$('form').onsubmit=e=>{e.preventDefault();update();begin()}
$('again').onclick=begin
$('change').onclick=()=>{
 clearGesture();setAngle(0)
 session++;game=null;resumeText='';controller=null;view('intro')
 audio.reset()
 stage.change('intro');stage.draw(0,null,{x:0,y:0},false)
}
function finish(){
 if(mode!=='play')return
 clearGesture()
 controller=null
 if(!game.active){$('change').click();return}
 const tail=escapeTail(game)
 if(!closing&&tail&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   closing={...tail,started:performance.now()}
   setAngle(0,true)
   $('finish').textContent=t('スキップ')
   $('hint').textContent=''
   return
 }
 closing=null
 stage.draw(0,game,point,false,true)
 const stats=summarize(game)
 const out=certificate($('card'),$('world'),game,img,review(game,stats))
 const earned=album.record(resultKey(out,game),game,stats)
 showReview(out,game,stats,earned)
 view('end')
 audio.result(voiceReport(game).quote)
 $('endKind').textContent=out.discovery||out.faceName||t(out.percent?'育毛記録':out.angry?'教祖ご立腹':out.perfect?'お世話完了':'収穫完了')
 $('headline').textContent=out.headline
 const current=session
 setupShare(out,game,icon,()=>current===session)
 resumeText=out.percent?'今度は、どこまで伸ばします？':out.discovery?'今度はどんな子かしら。':out.faceName?'……今度はお口にお願いしますわ。':out.angry?'今度は目を避けてくださる？':out.perfect?'もう一口、いただいても？':game.warning?'あの豪雨、覚えてますわよ。':'さっきの{n}人、ちゃんと連れて帰りました？'
 resumeCount=out.n
 audio.plop(2)
}
$('finish').onclick=finish
$('save').onclick=()=>{
 const a=document.createElement('a');a.download=t('満足園芸部')+'_'+spec.number+'_'+(t(game.sprout?.name)||report(game).faceName||game.seeds.length+(lang==='en'?'-':'')+countUnit(game.seeds.length))+'.png'
 a.href=$('card').toDataURL('image/png');a.click()
}
function countFlowers(time){
 const single=game.sprout&&!game.seeds.length
 const fled=allFled(game,time)
 const growing=game.hair>0&&!game.seeds.length&&!game.sprout&&scalp(game.splash?.z)
 $('lines').classList.toggle('longhair',game.hair>.78)
 $('unit').parentElement.classList.toggle('growing',growing)
 $('count').textContent=growing?hairPercent(game):single?1:game.seeds.length
 const unit=growing?'%':single?t('株'):fled?t('人逃走'):countUnit(game.seeds.length)
 $('unit').parentElement.classList.toggle('escaped',!!fled)
 if($('unit').textContent!==unit)$('unit').textContent=unit
}
function gauge(){
 const remain=LIMIT-game.clock
 $('bar').style.transform='scaleX('+clamp(remain/LIMIT)+')'
 $('sec').textContent=remain.toFixed(1)+' '+t('秒')
 countFlowers(game.clock)
 const action=t(!game.active?'もどる':game.seeds.length||game.sprout?'収穫する':'終了する')
 if($('finish').textContent!==action)$('finish').textContent=action
}
function tickWater(now){
 if(mode!=='play'||paused||closing)return
 if(!game.active&&controller===null){stamp=now;return}
 const dt=Math.max(0,(now-stamp)/1000)
 stamp=now
 const old=game.seeds.length,previous=game.sprout,hair=game.hair
 move(game,controller!==null?stage.target(point,game.touching?game.last:null):point,dt,controller!==null)
 if(old!==game.seeds.length)audio.plop(game.seeds.length)
 if(!previous&&game.sprout)audio.plop(3)
 else if(hair<1&&game.hair===1&&!game.seeds.length)audio.plop(2)
 gauge()
 if(game.clock>=LIMIT){finish();return}
 const text=reaction(game)
 const speaker=haunted(game)?'？？？':t('残念院さん')
 if($('speaker').textContent!==speaker)$('speaker').textContent=speaker
 if(text!==$('say').textContent){
   $('say').textContent=text
   audio.say(voiceReaction(game))
 }
}
function down(id){
 if(mode!=='play'||controller!==null||paused||closing)return
 const now=performance.now()
 tickWater(now)
 if(mode!=='play'||closing)return
 stage.showAim();controller=id
 stamp=now
}
function up(id){
 if(controller===null||controller!==id||mode!=='play')return
 tickWater(Math.max(stamp+8,performance.now()));controller=null
 if(game)game.touching=false
}
const field=$('field')
let yaw=0,gesture=null
function hint(touch){
 const label=t(touch?'鉢を横スワイプで回転　・　長押しで水やり':'右ドラッグで回転　・　左長押しで水やり')
 if($('hint').textContent!==label)$('hint').textContent=label
}
function setAngle(angle,active=false){
 yaw=stage.turn(angle,active)
 field.classList.toggle('turning',active)
 $('front').hidden=mode==='end'||yaw===0
 $('front').title=t('正面に戻す（現在 {a}°）',{a:Math.round(yaw*180/Math.PI)})
}
function clearGesture(){
 const g=gesture
 if(!g)return
 gesture=null
 clearTimeout(g.timer)
 if(g.kind==='turn')setAngle(yaw)
 if(field.hasPointerCapture(g.id))field.releasePointerCapture(g.id)
}
function pour(g){
 if(gesture!==g||mode!=='play')return
 g.kind='water';point=g.point;down(g.id)
}
function drag(e){
 const g=gesture
 const dx=e.clientX-g.x,dy=e.clientY-g.y
 if(g.kind==='pending'){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return
   clearTimeout(g.timer);g.moved=true
   if(Math.abs(dx)<8)return
   g.kind='turn'
 }
 if(g.kind==='turn'){
   if(mode==='play'&&!closing)game.observations.radians+=Math.abs(dx-(g.previousX||0))*g.factor
   g.previousX=dx
   setAngle(g.yaw+dx*g.factor,true)
 }else if(g.kind==='water'){
   tickWater(performance.now())
   point=stage.locate(e.clientX,e.clientY)
 }
}
$('front').onclick=()=>{if(!gesture&&controller===null)setAngle(0)}
field.onpointerdown=e=>{
 if(!stage||mode==='end'||closing||!e.isPrimary||gesture||controller!==null)return
 const touch=e.pointerType==='touch'
 if(e.button!==2&&(e.button!==0||(!touch&&mode==='intro')))return
 e.preventDefault();field.setPointerCapture(e.pointerId)
 if(mode==='play')hint(touch)
 const g=gesture={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,point:stage.locate(e.clientX,e.clientY),
   factor:2*Math.PI/Math.min(640,field.clientWidth),kind:'pending',at:performance.now()}
 if(e.button===2){g.kind='turn';setAngle(yaw,true);return}
 if(!touch){pour(g);return}
 // The clay body stays draggable for as long as a finger rests on it.
 const onBody=Math.abs(g.point.x)<1.08&&g.point.y<.82
 if(mode==='play'&&!onBody)g.timer=setTimeout(()=>pour(g),300)
}
field.onpointermove=e=>{
 if(closing)return
 if(!stage||!e.isPrimary)return
 if(gesture?.id===e.pointerId){drag(e);return}
 if(mode==='play'&&!gesture&&e.pointerType==='mouse'&&!e.buttons&&controller===null){
   stage.showAim()
   point=stage.locate(e.clientX,e.clientY)
 }
}
field.onpointerup=e=>{
 const g=gesture
 if(g?.id!==e.pointerId)return
 if(g.kind!=='water')drag(e)
 if(g.kind==='pending'&&!g.moved&&performance.now()-g.at<300)pour(g)
 up(g.id);clearGesture()
}
field.onpointercancel=field.onlostpointercapture=e=>{
 if(gesture?.id!==e.pointerId)return
 up(e.pointerId);clearGesture()
}
field.oncontextmenu=e=>e.preventDefault()
window.addEventListener('keydown',e=>{
 if(mode!=='play'||closing||gesture||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('button'))return
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)down('keyboard')}
 if(e.key.startsWith('Arrow')){
   e.preventDefault();stage.showAim()
   point={x:clamp(point.x+(e.key==='ArrowLeft'?-.11:e.key==='ArrowRight'?.11:0),-2,2),y:clamp(point.y+(e.key==='ArrowUp'?.11:e.key==='ArrowDown'?-.11:0),0,4)}
 }
})
window.addEventListener('keyup',e=>{if(e.code==='Space')up('keyboard')})
function releaseInput(){if(controller!==null)up(controller);clearGesture()}
window.addEventListener('blur',releaseInput)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)releaseInput()
 paused=document.hidden;stamp=performance.now()
})
function frame(t){
 if(!document.hidden&&mode!=='end'&&t-lastClock>1000/42){
   lastClock=t
   if(mode==='play')tickWater(performance.now())
   if(closing){
     const clock=closing.from+Math.max(0,performance.now()-closing.started)/1000
     if(clock>=closing.end)finish()
     else{
       const frameGame={...game,clock,touching:false,splash:{x:.54,y:1.035,z:'sprout'}}
       countFlowers(clock)
       $('say').textContent=reaction(frameGame)
       audio.say(voiceReaction(frameGame))
       stage.draw(t/1000,frameGame,point,false)
     }
   }else if(mode!=='end')stage.draw(t/1000,game,point,controller!==null)
 }
 requestAnimationFrame(frame)
}
const modelError='3Dを読み込めませんでした。通信環境を確認し、WebGL 2 に対応した最新のブラウザで再読み込みしてください。'
function localize(){
 const tr=(id,key)=>{$(id).textContent=t(key)}
 document.documentElement.lang=lang==='zh'?'zh-Hans':lang
 audio.refresh()
 album.refresh()
 document.title=t('教祖に水をやるだけ。')+'｜'+t('満足園芸部')
 document.documentElement.style.setProperty('--game-font',font())
 $('lang').value=lang
 $('lang').setAttribute('aria-label',t('言語'))
 $('world').setAttribute('aria-label',t('右ドラッグか横スワイプで鉢を回転。左ボタンか長押しで水やり'))
 $('front').setAttribute('aria-label',t('鉢を正面に戻す'))
 $('front').innerHTML=icon('redo')+' '+t('正面')
 if(stage)setAngle(yaw)
 document.querySelector('.greeting').innerHTML='<b>'+t('残念院さん')+'</b>'+t('お水を一口、いただける？')
 for(const el of document.querySelectorAll('.club'))el.textContent=t('満足園芸部')
 tr('duration','12秒のお世話')
 document.querySelector('h1').innerHTML=title()
 $('portrait').setAttribute('aria-label',t('アイコン画像を選ぶ'))
 document.querySelector('label[for=name]').textContent=t('あなたの名前')
 $('name').placeholder=t('名無し')
 tr('clear','外す')
 tr('privacy','画像はこの端末の中だけで使います')
 $('begin').innerHTML=icon('can')+' '+t('水をあげる')+' <span>→</span>'
 $('save').innerHTML=icon('save')+' '+t('観察記録を画像保存')
 $('post').innerHTML=icon('x')+' '+t('投稿画面へ')
 document.querySelector('#menu small').textContent=t('Xに画像を付ける場合は、保存した画像を選んでください')
 $('again').innerHTML=icon('redo')+' '+t('もう一度育てる')
 tr('change','名前・アイコンを変える')
 const boot=$('boot')
 if(boot){
   if(boot.classList.contains('error'))boot.textContent=t(modelError)
   else boot.innerHTML=bloom+' '+t('鉢を運んでいます…')
 }
 document.querySelector('.num').dataset.hair=t('髪')
 update()
}
initLanguage()
$('lang').onchange=()=>{rememberLanguage($('lang').value);localize()}
view('intro');localize()
try{
 stage=await createStage($('world'),$('back'));stage.draw(0,null,null,false)
 $('boot').remove();$('begin').disabled=loading;requestAnimationFrame(frame)
}catch(err){
 console.error(err)
 stage=null
 $('boot').classList.add('error')
 $('boot').textContent=t(modelError)
}
