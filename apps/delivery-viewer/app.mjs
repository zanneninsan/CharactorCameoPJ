import {headers,prepare,predicate,driveLink,exportCsv} from './ledger.mjs';
const $=id=>document.getElementById(id);
const paths={
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  pc:'M3 4h18v13H3zM12 17v4M8 21h8',
  cloud:'M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 1 1 0 8z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  video:'M3 5h18v14H3zM10 9l5 3-5 3z',
  image:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8a1 1 0 1 0 .01 0',
  audio:'M9 18V6l11-3v12M9 18a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3',
  other:'M5 2h9l5 5v15H5zM14 2v6h5',
  bookmark:'M6 3h12v18l-6-4-6 4z',
  calendar:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 15h3',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  added:'M3 5h18v14H3zM12 9v6M9 12h6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.01',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  refresh:'M20 11A8 8 0 1 0 18 18M20 5v6h-6',
  menu:'M3 6h18M3 12h18M3 18h18',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  sort:'M3 5h11M3 10h8M3 15h5M17 5v15m-4-4 4 4 4-4',
  close:'M6 6l12 12M18 6 6 18', left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
  copy:'M8 8h12v13H8zM15 5V3H3v13h2',
  external:'M13 4h7v7M20 4 10 14M10 5H4v15h15v-6',
  folder:'M2 6h8l2 2h10v12H2z'
};
function node(tag,text,cls) {
  const el=document.createElement(tag);
  if (cls) el.className=cls;
  if (text!=null) el.textContent=text;
  return el;
}
function icon(key) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',paths[key]);
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
function button(label,key,fn,cls='') {
  const b=node('button',cls.includes('icon')?'':label,cls);
  b.type='button';
  b.title=label;
  b.setAttribute('aria-label',label);
  if(key) b.prepend(icon(key));
  b.onclick=fn;
  return b;
}
function link(url,label,key,cls='') {
  const a=node('a',cls.includes('icon')?'':label,cls);
  a.title=label;
  a.setAttribute('aria-label',label);
  a.target='_blank';
  a.rel='noopener noreferrer';
  a.prepend(icon(key));
  if(driveLink(url)) a.href=driveLink(url);
  else a.hidden=true;
  return a;
}
const fmt=n=>n.toLocaleString('ja-JP');
const date=ago=>new Date(Date.now()+9*3600000-ago*86400000).toISOString().slice(0,10);
const size=value=>{
  let n=Number(value),i=0;
  if(!Number.isFinite(n)) return '—';
  while(n>=1024 && i<4){n/=1024;i++;}
  return (+n.toFixed(n<10?2:1))+' '+['B','KB','MB','GB','TB'][i];
};
let timer;
function toast(text) {
  const t=$('toast');
  t.textContent=text;
  t.hidden=false;
  const dialog=document.querySelector('dialog[open]');
  (dialog||document.body).append(t);
  clearTimeout(timer);
  timer=setTimeout(()=>t.hidden=true,2200);
}
async function copy(value,label) {
  try {await navigator.clipboard.writeText(value); toast(label+'をコピーしました');}
  catch {toast('コピーできませんでした。詳細から文字を選択してください');}
}
const labels={all:'すべての納品',video:'動画',image:'画像',audio:'音声',other:'その他',added:'前回同期後の追加'};
const selects={type:['形式',9],agent:['実行環境',5],model:['モデル・ツール',7]};
const defaults={group:'all',query:'',from:'',to:'',type:'',agent:'',model:'',sort:'new'};
let state={...defaults}, source='local', items=[], result=[], page=1, saved=[], ready=false, hasIds=false;
const storageKey='delivery.saved.v1';
try { saved=JSON.parse(localStorage.getItem(storageKey)||'[]'); } catch { saved=[]; }
function saveList(next) {
  try {localStorage.setItem(storageKey,JSON.stringify(next));saved=next;sidebar();}
  catch {toast('このブラウザに保存できませんでした');}
}
function sidebar() {
  const counts={all:items.length,added:0};
  for(const it of items) {
    counts[it.category]=(counts[it.category]||0)+1;
    if(it.added)counts.added++;
  }
  const makeGroup=g=>{
    const b=button(labels[g],g,()=>apply(g==='all'?{}:{...state,group:g}));
    b.append(node('span',fmt(counts[g]||0),'num'));
    b.classList.toggle('selected',state.group===g);
    return b;
  };
  $('groups').replaceChildren(...['all','video','image','audio','other'].filter(k=>k==='all'||counts[k]).map(makeGroup));
  $('quick').replaceChildren(button('今日の納品','calendar',()=>apply({...state,from:date(0),to:date(0)})),
    button('過去7日間','clock',()=>apply({...state,from:date(6),to:date(0)})));
  if(hasIds) $('quick').append(makeGroup('added'));
  $('saved').replaceChildren();
  if(!saved.length) $('saved').append(node('p','よく使う条件を「検索を保存」から登録できます。'));
  saved.forEach(({name,filter},i)=>{
    const row=node('div',null,'saved');
    const b=button(name,'bookmark',()=>{
      if(filter.group==='added'&&!hasIds) return toast('ローカル台帳で使える検索です');
      apply(filter);
    });
    b.title=name;
    row.append(b,button(name+'を削除','close',()=>{if(confirm('「'+name+'」を保存した検索から削除しますか？'))saveList(saved.filter((_,j)=>j!==i));},'icon'));
    $('saved').append(row);
  });
}
function apply(changes) {
  state={...defaults,...changes};
  for(const id of ['query','sort',...Object.keys(selects)]) $(id).value=state[id];
  document.body.classList.remove('expanded');
  sidebar();
  search();
}
const collate=new Intl.Collator('ja',{numeric:true});
function search() {
  const {from,to,sort,group}=state;
  $('heading').textContent=labels[group];
  $('period').lastChild.textContent=from||to?(from===to?from:(from||'')+' 〜 '+(to||'')):'期間';
  $('period').classList.toggle('chosen',!!(from||to));
  for(const id in selects) $(id).classList.toggle('chosen',!!state[id]);
  $('clear').hidden=!['from','to','type','model','agent','query'].some(k=>state[k]);
  result=items.filter(predicate(state));
  result.sort((a,b)=>{
    if(sort==='name') return collate.compare(a.r[2],b.r[2]);
    if(sort==='large'||sort==='small') return (sort==='large'?-1:1)*(+a.r[10]-b.r[10]);
    return (sort==='old'?1:-1)*a.r[0].localeCompare(b.r[0]);
  });
  $('count').textContent=fmt(result.length)+' 件';
  $('export').disabled=!result.length;
  showPage(1);
}
function detail(it) {
  const r=it.r, body=$('detailBody');
  const actions=node('div',null,'actions');
  actions.append(link(r[3],'Driveで開く','external','accent'),link(r[8],'フォルダ','folder'));
  body.replaceChildren(node('h4',r[1]),actions);
  const dl=node('dl');
  for(const i of [2,4,0,9,10,5,6,7,11,12,13,3,8]) {
    const dd=node('dd');
    dd.append(node('span',r[i]||'—'));
    if(r[i]) dd.append(button(headers[i]+'をコピー','copy',()=>copy(r[i],headers[i]),'icon'));
    dl.append(node('dt',headers[i]),dd);
  }
  body.append(dl);
  $('detail').showModal();
  $('detail').scrollTop=0;
}
function rowFor(it) {
  const {r,category}=it, tr=node('tr');
  const cells=Array.from({length:5},()=>tr.appendChild(node('td')));
  const file=node('div',null,'file');
  const thumb=node('div',null,'thumb '+category);
  thumb.append(icon(category));
  const desc=node('div',null,'desc');
  const title=button(r[1]||r[2],null,()=>detail(it),'fileTitle');
  const sub=node('div',null,'sub');
  sub.append(node('b',r[9]||'—'),node('span',r[2]));
  sub.title=r[2];
  desc.append(title,sub);
  file.append(thumb,desc);
  cells[0].append(file);
  const agent=node('div',r[5]||'—','agent '+(r[5]==='Codex'?'codex':r[5]==='Claude Code'?'claude':'unknown'));
  const session=node('div',r[6]||'—','session');
  session.title=r[6];
  cells[1].append(agent,session);
  cells[2].append(node('div',it.day.replaceAll('-','/')),node('div',r[0].slice(11,19),'time'));
  cells[3].textContent=size(r[10]);
  const actions=node('div',null,'buttons');
  actions.append(button('ローカルパスをコピー','copy',()=>copy(r[4],'パス'),'icon'),
    link(r[3],'Driveで開く','external','icon drive'));
  actions.firstChild.disabled=!r[4]||r[4]==='未確認';
  cells[4].append(actions);
  tr.onclick=e=>{if(!e.target.closest('button,a')&&!window.getSelection().toString()) detail(it);};
  return tr;
}
function showPage(n) {
  const limit=+$('limit').value, total=result.length, pages=Math.max(1,Math.ceil(total/limit));
  page=Math.max(1,Math.min(pages,n));
  const start=(page-1)*limit;
  $('rows').replaceChildren(...result.slice(start,start+limit).map(rowFor));
  $('scroll').scrollTop=0;
  $('empty').hidden=total>0;
  $('empty').textContent=ready?'一致する納品がありません。検索条件を変更してください。':'台帳を読み込み中…';
  $('range').textContent=total?fmt(total)+' 件中 '+fmt(start+1)+'–'+fmt(Math.min(total,start+limit))+' 件':'0 件';
  const prev=button('前のページ','left',()=>showPage(page-1),'icon');
  const next=button('次のページ','right',()=>showPage(page+1),'icon');
  prev.disabled=page===1;
  next.disabled=page===pages;
  const buttons=[prev];
  let last=0;
  for(let p=1;p<=pages;p++) {
    if(p!==1&&p!==pages&&Math.abs(p-page)>1&&!(page<=2&&p<=3))continue;
    if(p>last+1)buttons.push(node('span','…'));
    const b=button(String(p),null,()=>showPage(p));
    if(page===p)b.setAttribute('aria-current','page');
    buttons.push(b);
    last=p;
  }
  $('pages').replaceChildren(...buttons,next);
}
async function load(which) {
  const refresh=$('refresh');
  for(const id of ['local','sheet','refresh']) $(id).disabled=true;
  refresh.classList.add('busy');
  $('stamp').textContent=which==='sheet'?'シートを取得中…':'読み込み中…';
  const message=$('message');
  message.hidden=true;
  try {
    const res=await fetch('/api/'+which,{headers:{'X-Ledger':'read'}});
    if(!res.ok)throw Error();
    const data=await res.json();
    const added=new Set(data.added);
    const rows=data.rows.map(r=>prepare(r,added));
    hasIds=data.added!==null;
    items=rows;
    ready=true;
    source=which;
    for(const id of ['local','sheet']) $(id).setAttribute('aria-pressed',String(id===source));
    for(const [id,[name,index]] of Object.entries(selects)) {
      const values=[...new Set(items.map(item=>item.r[index]).filter(Boolean))].sort(collate.compare);
      if(state[id]&&state[id]!=='__empty__'&&!values.includes(state[id])) values.push(state[id]);
      $(id).replaceChildren(new Option(name,''),...values.map(v=>new Option(v,v)));
      if(id==='model') $(id).add(new Option('未記録','__empty__'));
    }
    if(state.group==='added'&&!hasIds)state.group='all';
    if(data.skipped || data.unchanged===false) {
      message.hidden=false;
      message.textContent=data.skipped?data.skipped+' 件の記録を読み込めませんでした。':'シートの内容に前回同期時との差分があります。';
    }
    $('stamp').textContent=new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})+' 取得';
    apply(state);
  } catch {
    $('stamp').textContent='取得失敗';
    message.hidden=false;
    message.textContent=(which==='sheet'?'スプレッドシートを取得できません。接続とDriveの認証を確認してください。':'このPCの台帳を読み込めません。')+(ready?' 直前の表示を維持しています。':'');
    if(!ready)$('empty').textContent='取得元を切り替えるか、再読み込みしてください。';
  } finally {
    for(const id of ['local','sheet','refresh']) $(id).disabled=false;
    refresh.classList.remove('busy');
  }
}
for(const id of ['local','sheet']) $(id).onclick=()=>load(id);
$('refresh').onclick=()=>load(source);
$('query').oninput=e=>{state.query=e.target.value;search();};
for(const id of [...Object.keys(selects),'sort'])$(id).onchange=e=>{state[id]=e.target.value;search();};
$('limit').onchange=()=>showPage(1);
$('clear').onclick=()=>apply({group:state.group});
$('menu').onclick=()=>document.body.classList.toggle('expanded');
$('shade').onclick=()=>document.body.classList.remove('expanded');
$('period').onclick=()=>{
  $('from').value=state.from;
  $('to').value=state.to;
  $('dates').showModal();
};
$('dateform').onsubmit=e=>{
  e.preventDefault();
  const from=$('from').value,to=$('to').value;
  if(from&&to&&from>to)return toast('開始日と終了日を確認してください');
  $('dates').close();
  apply({...state,from,to});
};
$('resetDates').onclick=()=>{$('dates').close();apply({...state,from:'',to:''});};
$('save').onclick=()=>{$('name').value=state.query.slice(0,48);$('naming').showModal();$('name').select();};
$('saveform').onsubmit=e=>{
  e.preventDefault();
  const name=$('name').value.trim();
  if(!name)return toast('検索名を入力してください');
  $('naming').close();
  saveList([...saved,{name,filter:{...state}}]);
};
$('tips').onclick=()=>$('guide').showModal();
for(const q of ['ファンアート 種類:MP4 -試作','環境:Codex モデル:"Seedance 2.5"','以降:'+date(6)+' -種類:PNG']) {
  $('samples').append(button(q,'search',()=>{$('guide').close();apply({query:q});}));
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open]')&&e.target.tagName!=='INPUT'){
    e.preventDefault();$('query').focus();
  }
  if(e.key==='Escape')document.body.classList.remove('expanded');
});
$('export').onclick=()=>{
  const a=node('a');
  a.href=URL.createObjectURL(new Blob([exportCsv(result.map(i=>i.r))],{type:'text/csv;charset=utf-8'}));
  a.download='納品台帳_'+date(0)+'_'+result.length+'件.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
load('local');
