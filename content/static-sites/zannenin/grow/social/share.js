import {site,locales,results} from './config.js?v=2'

const strings={
 ja:['画像を準備中…','画像でシェア','画像をコピー','投稿文をコピー','画像コピー＋Xへ','リンクで投稿','Xで画像を貼り付けてください','画像をコピーしました','投稿文とリンクをコピーしました','画像を保存してから添付してください','画像を渡せませんでした。保存して添付してください','共有先で画像と本文を確認してください','画像をコピーしてXの投稿画面へ。貼り付けは','投稿画面が開かない場合は「リンクで投稿」を押してください','この文をコピーしてください','名前・アイコン入りの画像を共有します'],
 en:['Preparing…','Share image','Copy image','Copy post','Copy + open X','Post link','Paste the image in X','Image copied','Post and link copied','Save the image to attach it','Image sharing failed. Save and attach the image.','Check the image and text in the app','Copy and open X, then paste with','If X did not open, select Post link','Copy this text','The image includes your name and icon'],
 zh:['正在准备…','分享图片','复制图片','复制文案','复制图片并打开 X','发布链接','请在 X 中粘贴图片','图片已复制','文案和链接已复制','请保存图片后再添加','无法分享图片，请保存后添加','请在分享应用中确认图片和文案','复制图片并打开 X，然后粘贴','如果 X 未打开，请点「发布链接」','请复制这段文字','图片包含昵称和头像'],
 ko:['준비 중…','이미지 공유','이미지 복사','글 복사','복사 후 X 열기','링크 게시','X에서 이미지를 붙여넣으세요','이미지를 복사했어요','글과 링크를 복사했어요','저장한 이미지를 첨부해 주세요','이미지를 공유할 수 없어요. 저장 후 첨부해 주세요.','공유 앱에서 이미지와 글을 확인하세요','이미지 복사 후 X에서 붙여넣기','X가 열리지 않으면 링크 게시를 누르세요','이 글을 복사하세요','이미지에 이름과 아이콘이 포함돼요']
}
export function resultKey(out,game){
 const key=out.discovery?game.sprout?.kind:out.percent!=null?(out.percent===100?'hair':'sprout'):
   out.faceName?game.face?.kind:out.perfect?'perfect':out.angry?'angry':'bloom'
 return results.includes(key)?key:'home'
}
export function compose(out,game,language){
 const lang=locales.includes(language)?language:'ja'
 const key=resultKey(out,game)
 const url=new URL(key==='home'?'./':'r-'+lang+'-'+key+'.html?lang='+lang,site).href
 // Keep the line containing the tag and the link when a long name or translation nears the limit.
 const lines=out.text.trim().split('\n')
 const weight=s=>Array.from(s).reduce((n,c)=>n+(c.codePointAt(0)<0x1100?1:2),0)
 if(lines.length>=4&&weight(lines.join('\n'))>254)lines.splice(2,1)
 if(lines.length>=3&&weight(lines.join('\n'))>254)lines.splice(out.review?0:1,1)
 let body=lines.join('\n')
 if(weight(body)>254){
   let a=''
   for(const c of new Intl.Segmenter(lang,{granularity:'grapheme'}).segment(body)){
     if(weight(a+c.segment)>250)break
     a+=c.segment
   }
   body=a+'…'
 }
 const text=body+'\n'+url
 return {url,text,href:'https://twitter.com/intent/tweet?text='+encodeURIComponent(text)}
}

export function setupShare(out,game,icon,valid){
 const $=id=>document.getElementById(id)
 const language=document.documentElement.lang.split('-')[0]
 const t=strings[language]||strings.ja
 const {text,href}=compose(out,game,language)
 const btn=$('share'),post=$('post'),hint=document.querySelector('#menu small')
 const label=(el,mark,txt)=>{el.innerHTML=icon(mark);el.append(' '+txt)}
 const active=()=>valid()&&$('app').dataset.mode==='end'
 const touch=matchMedia('(pointer:coarse)').matches||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1)
 const paste=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘V':'Ctrl+V'
 const canCopy=!!(navigator.clipboard?.write&&window.ClipboardItem&&(!ClipboardItem.supports||ClipboardItem.supports('image/png')))
 const tools=document.createElement('span'),message=document.createElement('span')
 message.setAttribute('role','status')
 hint.classList.add('social-hint')
 hint.replaceChildren(message,tools)
 const say=s=>{if(active())message.textContent=s}
 const link=document.createElement('a')
 link.target='_blank';link.rel='noopener noreferrer';link.href=href;link.textContent=t[5]
 const copy=document.createElement('button')
 copy.type='button';copy.textContent=t[3]
 copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(text);say(t[8])}
   catch{if(active())window.prompt(t[14],text)}
 }
 post.href=href;post.onclick=null;post.removeAttribute('title')
 label(post,'x',t[5])
 btn.disabled=true;btn.onclick=null;label(btn,'share',t[0])
 say(t[15])
 function ready(file){
   if(!active())return
   let native=false
   try{native=!!(file&&navigator.share&&navigator.canShare?.({files:[file]}))}catch{}
   const imageCopy=file&&canCopy
   const combined=imageCopy&&(!touch||!native)
   tools.replaceChildren()
   if(native||imageCopy)tools.append(copy)
   if(combined)tools.append(link)
   label(btn,native?'share':'copy',native?t[1]:imageCopy?t[2]:t[3])
   label(post,'x',combined?t[4]:t[5])
   btn.disabled=false
   say(combined?t[12]+' '+paste:native?t[11]:t[9])
   async function copyPng(openX){
     try{
       // Write while the game still has focus. Opening X first loses clipboard access.
       await navigator.clipboard.write([new ClipboardItem({'image/png':file})])
     }catch{if(active()&&openX){post.onclick=null;post.removeAttribute('title');label(post,'x',t[5]);link.remove()}say(t[10]);return}
     if(!active())return
     say(t[7]+' · '+t[6]+' ('+paste+')')
     if(openX){
       let tab
       try{
         tab=window.open('about:blank','_blank')
         if(!tab)throw Error('blocked')
         tab.opener=null
         tab.location.replace(href)
       }catch{tab?.close();say(t[7]+' · '+t[13]+' ('+paste+')')}
     }
   }
   if(combined){
     post.title=t[12]+' '+paste
     post.onclick=e=>{
       if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return
       e.preventDefault()
       void copyPng(true)
     }
   }else{post.removeAttribute('title');post.onclick=null}
   btn.onclick=async()=>{
     if(!native)return imageCopy?copyPng(false):copy.onclick()
     let data={files:[file],text}
     try{
       if(!navigator.canShare(data))data={files:[file]}
       await navigator.share(data)
       say(t[11])
     }catch(e){
       if(e.name!=='AbortError')say(t[10])
     }
   }
 }
 try{
   $('card').toBlob(blob=>ready(blob?new File([blob],'garden-'+game.spec.number+'.png',{type:'image/png'}):null),'image/png')
 }catch{ready(null)}
}
