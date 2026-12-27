// 残念院さんの収録音声。顔、プレイヤー名、入力画像を音声データに含めない。
const lookup = new Map([["お水を一口、いただける？","welcome"],
["くすぐった、ふふっ……！","tickle"],
["そこ、弱いんですってば。","tickle-end"],
["あははっ、待って、息っ……！","giggle"],
["笑わせてどうするんですの。","giggle-end"],
["……そんなに見ないでくださる？","shy"],
["頬が赤いのは、夕日のせいですわ。","shy-end"],
["……っ、泣いてませんわ。","tears"],
["これは……さっきのお水です。","tears-end"],
["ひゃっ、冷たっ！","cold"],
["……いま、変な声出た？","cold-end"],
["……わざと、ですわね？","doubt"],
["そのじょうろ、置きましょうか。","doubt-end"],
["へっ……へくちっ！","sneeze"],
["鼻から飲めると思った？","sneeze-end"],
["まあ……なんて綺麗な百合。","lily"],
["……これ、あたしに？","lily-end"],
["ひとつ、ふたつ……目？","curse"],
["待って。今、誰と目が合ったの？","curse-end"],
["まあ、お手伝いしてくれ……","deputy"],
["おまえも口がわからんのか！","deputy-end"],
["……あたしも！　鉢ごと連れてって！","plea"],
["{name}さん。今度は、あなたが目を閉じて。","whisper"],
["あら、そっちの子に？","other"],
["……今、鏡あります？","mirror"],
["えっ、そこで止めますの？","stop-hair"],
["口、反対側ですわよ。","back"],
["お水は、お口に……ん？","mouth-first"],
["ちょっと、髪……！","hair"],
["待って、もうちょっと。","more"],
["そこ！　そこで止めて！","there"],
["……目に入ったんですけど！","splash"],
["……ふう。おいしい。","tasty"],
["……止めてくださったのね。","relief"],
["ちょっと。見てないで取って。","take"],
["これ、あなたのお顔ですの？","your-face"],
["目！　そこ、目ですわよ！","eye"],
["目だって言ってんでしょ！","eye-again"],
["そうです。そっちが口です。","right-mouth"],
["そう、そこです。お花はもういいですから。","no-flowers"],
["あら、お優しい。","kind"],
["ごく、ごく……。","gulp"],
["……本当にお水だけくださるのね。","water-only"],
["今のは故意ですわね。","deliberate"],
["もう点呼は諦めましたわ。","roll-call"],
["そこ、もう満室ですってば！","full"],
["満遍なくやるな。","evenly"],
["そこからは飲めませんわよ。","side"],
["そこ、鉢ですわよ。","pot"],
["……机まで育ててどうするの。","desk"],
["聞こえますわ。水の音だけ。","ear"],
["もう、止めてくださる？","enough"],
["……口、あるんですけど。","have-mouth"],
["待って。なんか生えた。","sprout"],
["水道水でよかったんですの……？","tap"],
["あの、続きを。","continue"],
["ここでやめるのが一番ひどい。","worst"],
["……普通にありがとうございます。","thanks"],
["一滴でも、目は目。","one-drop"],
["目薬だって一滴ですわよ。","eye-drops"],
["一度止めて、またかけましたわね。","repeat"],
["最初の一口で、口の位置はご存じよね？","first-sip"],
["ここまで来ると、もう洗車ですわ。","car-wash"],
["後頭部に口があると思いましたの？","back-end"],
["途中まで普通でしたのに。","halfway"],
["最初から口でよかったんですのよ。","mouth-end"],
["鉢が手狭ですわ。あなたのせいで。","tight"],
["机に根を張られたのは初めてですわ。","roots"],
["耳元で全員、同じこと言ってる。","ear-end"],
["お一人でいらっしゃいましたよね？","alone"],
["髪のところで止めてほしかった。","too-far"],
["あの、髪はいつ生えますの？","when-hair"],
["最後の{sec}秒、見てただけですよね。","last-seconds"],
["{n}回も小分けにする意味、あります？","presses"],
["今度は、どこまで伸ばします？","again-hair"],
["今度はどんな子かしら。","again-child"],
["……今度はお口にお願いしますわ。","again-mouth"],
["今度は目を避けてくださる？","again-eyes"],
["もう一口、いただいても？","again-drink"],
["あの豪雨、覚えてますわよ。","again-rain"],
["さっきの{n}人、ちゃんと連れて帰りました？","again-people"]])
export function lineId(line){
 if(!line)return ''
 if(line.endsWith('さん。今度は、あなたが目を閉じて。'))return 'whisper'
 if(/^最後の\d+(?:\.\d+)?秒、見てただけですよね。$/.test(line))return 'last-seconds'
 if(/^\d+回も小分けにする意味、あります？$/.test(line))return 'presses'
 if(/^さっきの\d+人、ちゃんと連れて帰りました？$/.test(line))return 'again-people'
 return lookup.get(line)||''
}
export function installVoice(){
 const $=id=>document.getElementById(id)
 const key='grow-ja-voice-v1'
 const labels={
   ja:['声 ON','声 OFF','残念院さんの日本語ボイス'],
   en:['Voice on','Voice off','Japanese voice'],
   zh:['语音 开','语音 关','日语配音'],
   ko:['음성 켬','음성 끔','일본어 음성']
 }
 const Audio=window.AudioContext||window.webkitAudioContext
 const cache=new Map(), heard=new Set()
 let enabled=true,ctx=null,playing=null,queued='',timer=0,token=0,mode='intro',current='',gap=0
 try{enabled=localStorage.getItem(key)!=='off'}catch{}
 const button=document.createElement('button')
 button.type='button';button.id='growVoice'
 const css=document.createElement('style')
 css.textContent=`
 #growVoice {display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;pointer-events:auto;position:relative;cursor:pointer;z-index:3;box-sizing:border-box;font:800 13px/1 system-ui,sans-serif;letter-spacing:.02em;min-width:67px;min-height:34px;padding:0 9px;background:var(--paper,#fffdf3);border-radius:24px;border:2px solid var(--ink);color:var(--ink);box-shadow:0 2px 0 var(--ink)}
 #growVoice[hidden]{display:none!important}
 #growVoice[aria-pressed=true]{background:#a2efdc}
 #growVoice:focus-visible{outline:3px solid #1381b9;outline-offset:3px}
 .langbox #growVoice{margin:1px 3px 1px 0;min-height:30px;box-shadow:none;border-width:1.5px}
 #lines #growVoice{position:absolute;top:0;right:1em;transform:translateY(-86%)}
 #menu{position:relative}
 #menu:has(#growVoice:not([hidden])) #change{margin-right:80px;min-height:30px}
 #menu #growVoice{position:absolute;right:9px;bottom:calc(1em - 4px);min-height:29px;min-width:60px;padding:0 7px;font-size:12px}
 #intro>#growVoice{position:absolute;right:3%;top:max(3.2%,env(safe-area-inset-top))}
 @media(max-width:370px){.langbox #growVoice{min-width:57px;padding:0 6px} #menu #growVoice{min-width:55px;padding:0 5px}}
 `
 document.head.append(css)
 function refresh(){
   const locale=document.documentElement.lang.toLowerCase().split('-')[0]
   const [on,off,name]=labels[locale]||labels.ja
   button.hidden=!Audio
   button.textContent=enabled?on:off
   button.setAttribute('aria-pressed',String(enabled))
   button.setAttribute('aria-label',name)
   button.title=name
   const parent=mode==='play'?$('lines'):mode==='end'?$('menu'):document.querySelector('.langbox')||$('intro')
   if(parent&&button.parentElement!==parent)parent.append(button)
   if(button.hidden||!enabled)stop()
 }
 const audible=()=>enabled&&!document.hidden&&!!ctx
 function unlock(){
   if(!enabled||!Audio)return
   try{ctx??=new Audio();if(ctx.state!=='running')ctx.resume().catch(()=>{})}catch{}
 }
 function clear(){clearTimeout(timer);token++;queued=''}
 function stop(){
   clear()
   if(playing){
     const {source,amp}=playing
     playing=null
     const now=ctx.currentTime
     amp.gain.cancelScheduledValues(now)
     amp.gain.setTargetAtTime(.00001,now,.009)
     try{source.stop(now+.042)}catch{}
     gap=now+.055
   }
 }
 function buffer(id){
   if(!cache.has(id)){
     const uri=new URL('./ja/'+id+'.mp3',import.meta.url)
     const request=fetch(uri).then(r=>{if(!r.ok)throw Error(id);return r.arrayBuffer()})
       .then(data=>ctx.decodeAudioData(data)).catch(()=>{cache.delete(id);return null})
     cache.set(id,request)
   }
   return cache.get(id)
 }
 function schedule(id,delay){
   if(!id||!audible()||heard.has(id)||playing?.id===id)return
   queued=id
   const revision=++token
   timer=setTimeout(async()=>{
     if(revision!==token||!audible()||playing)return
     const clip=await buffer(id)
     if(revision!==token||!clip||!audible()||playing||id!==current)return
     const source=ctx.createBufferSource(),amp=ctx.createGain()
     source.buffer=clip
     amp.gain.value=.87
     source.connect(amp).connect(ctx.destination)
     const when=Math.max(ctx.currentTime,gap)
     playing={source,amp,id,until:when+clip.duration}
     queued='';heard.add(id)
     source.onended=()=>{
       source.disconnect();amp.disconnect()
       if(playing?.source!==source)return
       playing=null
       if(queued&&queued===current)schedule(queued,105)
     }
     source.start(when)
   },delay)
 }
 function say(line,final=false){
   const id=lineId(line)
   if(!final&&id===current)return
   current=id;clear()
   if(final&&playing&&playing.id!==id&&heard.has(id)){stop();return}
   if(!id||!audible()||playing?.id===id||heard.has(id))return
   if(final&&playing&&playing.until-ctx.currentTime>.65)stop()
   // Only the currently visible response can follow the active phrase.
   schedule(id,mode==='play'?85:115)
 }
 function begin(line){
   mode='play';stop();heard.clear();current='';refresh();unlock()
   current=lineId(line);schedule(current,0)
 }
 function result(line){mode='end';refresh();say(line,true)}
 function reset(){mode='intro';stop();current='';heard.clear();refresh()}
 button.addEventListener('click',()=>{
    enabled=!enabled
    try{localStorage.setItem(key,enabled?'on':'off')}catch{}
    refresh()
    if(enabled&&mode!=='intro'){unlock();if(current){heard.delete(current);schedule(current,10)}}
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 window.addEventListener('pagehide',stop)
 refresh()
 return {begin,say,result,reset,refresh}
}
