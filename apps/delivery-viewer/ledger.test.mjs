import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepare,parseCsv,exportCsv,predicate,driveLink} from './ledger.mjs';
import {serve,local} from './server.mjs';

const row=['2026-12-20 9:15:04','テロップ "完成",\n動画','sample.mp4','https://drive.google.com/open?id=a','D:\\work\\sample.mp4',
  'Codex','動画の書き出し','Model 2.5','','MP4',1024,'abc','def','a'];
const it=prepare(row,new Set(['a']));
test('CSV including quoted punctuation, dates and formula protection',()=>{
  const raw=exportCsv([row]);
  assert.deepEqual(parseCsv(raw),[row.map(String)]);
  assert.equal(it.r[0],'2026-12-20 09:15:04');
  assert.throws(()=>parseCsv('unrelated sheet'));
  assert.equal(parseCsv(exportCsv([row.with(1,'  =9')]))[0][1],"'  =9");
});
test('AND, phrase, NFKC, column, date, exclusion and source filters',()=>{
  assert.ok(predicate({group:'added',query:'ﾃﾛｯﾌﾟ モデル:"Model 2.5" 種類：ｍｐ４ -試作 以降:2026-12-20 以前:2026-12-20'})(it));
  assert.ok(predicate({group:'video',agent:'Codex',model:'Model 2.5',type:'MP4'})(it));
  for(const opts of [{group:'image'},{query:'-完成'},{query:'種類:MP'},{query:'ファイル:動画'},{from:'2026-12-21'},{to:'2026-12-19'},{model:'__empty__'}])
    assert.equal(predicate(opts)(it),false);
});
test('only Drive links can be opened',()=>{
  for(const url of ['javascript:alert(1)','https://drive.google.com.example.org','http://drive.google.com/']) assert.equal(driveLink(url),'');
  assert.equal(driveLink(row[3]),row[3]);
});
test('local view counts unreflected rows and ignores unrelated files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ledger-test-'));
  t.after(()=>rmSync(dir,{recursive:true}));
  const put=(file,obj)=>writeFileSync(join(dir,file),JSON.stringify(obj));
  put('item-a.json',row);
  put('other.json',row);
  assert.equal(local(dir).added,null);
  put('sheet.json',{ids:['b']});
  put('item-c.json',row);
  assert.deepEqual(local(dir),{rows:[row],added:['a'],skipped:1});
  put('sheet.json',{ids:['a']});
  assert.deepEqual(local(dir).added,[]);
});
test('loopback viewer serves only read requests for known routes',async t=>{
  const address='http://127.0.0.1:4387';
  const server=serve(address,()=>({rows:[row]}),()=>{throw Error('not signed in');});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const {request}=await import('node:http');
  function get(path,headers={},method='GET'){
    return new Promise((resolve,reject)=>{
      request({hostname:'127.0.0.1',port:server.address().port,path,method,
        headers:{host:'127.0.0.1:4387','x-ledger':'read',...headers}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject).end();
    });
  }
  assert.equal(await get('/api/local'),200);
  assert.equal(await get('/api/local',{origin:'https://example.org'}),403);
  assert.equal(await get('/api/local',{host:'example.org'}),403);
  assert.equal(await get('/api/local',{'x-ledger':''}),403);
  assert.equal(await get('/api/local',{},'POST'),403);
  assert.equal(await get('/server.mjs'),404);
  assert.equal(await get('/api/sheet'),503);
});
