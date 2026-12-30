export const headers = ['日時（日本時間）','内容','ファイル名','Drive URL','ローカル絶対パス','実行環境','実行セッション名','モデル・ツール','Driveフォルダ','種類','バイト数','セッションID','MD5','Drive ID'];

export function parseCsv(csv) {
  const rows = [];
  let row=[], cell='', quoted=false;
  const text=csv.replace(/^\uFEFF/,'')+'\n';
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') {
      if (quoted && text[i+1]==='"') { cell+='"'; i++; }
      else quoted=!quoted;
    } else if (!quoted && (c===',' || c==='\n')) {
      row.push(cell);
      cell='';
      if (c==='\n') {
        if (row.some(Boolean)) rows.push(row);
        row=[];
      }
    } else if (quoted || c!=='\r') cell+=c;
  }
  if (quoted || rows.shift()?.join('|')!==headers.join('|') || rows.some(r=>r.length!==headers.length)) throw Error('Unexpected sheet');
  return rows;
}
export function exportCsv(rows) {
  const quote=value=>{
    const s=String(value??'');
    return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+[headers,...rows].map(r=>r.map(quote).join(',')).join('\r\n');
}
const aliases = new Map([
  ['内容',1],['名前',2],['ファイル',2],['パス',4],['環境',5],['担当',5],['セッション',6],
  ['モデル',7],['フォルダ',8],['種類',9],['形式',9],['type',9],['id',13],['日付',0]
]);
const norm=s=>String(s??'').normalize('NFKC').toLowerCase();
export function prepare(row, added) {
  const r=row.map(v=>String(v??''));
  r[0]=r[0].replace(/ (\d):/,' 0$1:');
  const type=r[9].toUpperCase();
  const category=/^(MP4|MOV|MKV|WEBM|AVI|M4V)$/.test(type)?'video':
    /^(JPG|JPEG|PNG|WEBP|GIF|SVG|AVIF|BMP|TIF|TIFF|HEIC)$/.test(type)?'image':
    /^(WAV|MP3|M4A|FLAC|OGG|AAC)$/.test(type)?'audio':'other';
  const fields=r.map(norm);
  return {r,category,added:added.has(r[13]),fields,text:fields.join('\n'),day:r[0].slice(0,10)};
}
export function predicate({group,from,to,query='',type,agent,model}) {
  const terms=(norm(query).match(/(?:[^\s"]|"[^"]*")+/g)||[]).map(word=>{
    const negative=word.startsWith('-') && word.length>1;
    const part=word.slice(+negative).replaceAll('"','');
    const colon=part.indexOf(':');
    const key=colon>0?part.slice(0,colon):'';
    const field=aliases.get(key);
    const value=part.slice(colon+1);
    return item=>{
      let match;
      if (key==='以降' || key==='after') match=item.day>=value;
      else if (key==='以前' || key==='before') match=item.day<=value;
      else if (field===9) match=item.fields[9]===value;
      else if (field!==undefined) match=item.fields[field].includes(value);
      else match=item.text.includes(part);
      return match!==negative;
    };
  });
  return item=>(!group || group==='all' || (group==='added'?item.added:group===item.category)) &&
    (!from || item.day>=from) && (!to || item.day<=to) &&
    (!type || item.r[9]===type) && (!agent || item.r[5]===agent) &&
    (!model || (model==='__empty__'?!item.r[7]:item.r[7]===model)) && terms.every(test=>test(item));
}
export function driveLink(url) {
  try {
    const u=new URL(url);
    if (u.origin==='https://drive.google.com' && !u.username && !u.password) return u.href;
  } catch { /* No valid link. */ }
  return '';
}
