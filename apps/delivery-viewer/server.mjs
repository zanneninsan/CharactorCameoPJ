import http from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {parseCsv} from './ledger.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const directory = join(process.env.DRIVE_UPLOAD_CONFIG_DIR || join(homedir(), '.charactor-cameo-drive'), 'deliveries');
const here = fileURLToPath(import.meta.url);
const host = '127.0.0.1';
const port = Number(process.env.DELIVERY_VIEWER_PORT || 4387);
const origin = 'http://' + host + ':' + port;
const pages = new Map([['/', 'index.html'], ['/style.css', 'style.css'], ['/app.mjs', 'app.mjs'], ['/ledger.mjs', 'ledger.mjs']]);
const types = {html:'text/html', css:'text/css', mjs:'text/javascript'};
const json = file => JSON.parse(readFileSync(file, 'utf8'));

export function local(dir) {
  let ids;
  try { ids = new Set(json(join(dir, 'sheet.json')).ids); }
  catch { /* New ledger or no sync metadata. */ }
  const rows = [], added = [];
  let skipped = 0;
  for (const name of readdirSync(dir)) {
    if (!/^item-[\w-]+\.json$/.test(name)) continue;
    try {
      const row = json(join(dir, name));
      if (!Array.isArray(row) || row.length !== 14 || name !== 'item-'+row[13]+'.json') throw Error();
      rows.push(row);
      if (ids && !ids.has(row[13])) added.push(row[13]);
    } catch { skipped++; }
  }
  return {rows, added:ids ? added : null, skipped};
}

// Run the optional project helper in isolation. It can exit on an expired login.
async function cloud() {
  const state = json(join(directory, 'sheet.json'));
  if (!/^[\w-]+$/.test(state.id)) throw Error('invalid id');
  const helper = process.env.DELIVERY_DRIVE_HELPER || join(root, '../../scripts/drive-upload.mjs');
  const {accessToken} = await import(pathToFileURL(resolve(helper)).href);
  const token = await accessToken();
  const get = async suffix => {
    const res = await fetch('https://www.googleapis.com/drive/v3/files/'+state.id+suffix, {
      headers:{Authorization:'Bearer '+token}, signal:AbortSignal.timeout(20000)
    });
    if (!res.ok) throw Error('Drive '+res.status);
    return res;
  };
  const meta = await (await get('?fields=mimeType,trashed,appProperties')).json();
  if (meta.trashed || meta.mimeType !== 'application/vnd.google-apps.spreadsheet' ||
      meta.appProperties?.ledger !== 'charactor-cameo-deliveries-v1') throw Error('unknown ledger');
  const csv = await (await get('/export?mimeType=text%2Fcsv')).text();
  const rows = parseCsv(csv);
  return {rows, added:null, skipped:0, unchanged:createHash('sha256').update(csv).digest('hex') === state.exportHash};
}

export function serve(address, loadLocal, loadCloud) {
  return http.createServer(async (req, res) => {
    const send = (status, body, mime='application/json') => {
      res.writeHead(status, {'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
        'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"});
      res.end(body);
    };
    if (req.method !== 'GET' || 'http://' + req.headers.host !== address ||
        (req.headers.origin && req.headers.origin !== address) || req.headers['sec-fetch-site']==='cross-site')
      return send(403,'{}');
    try {
      if (req.url==='/health') return send(200,'{"app":"delivery-viewer"}');
      const page = pages.get(req.url);
      if (page) return send(200,readFileSync(join(root,page)),types[page.split('.').pop()]);
      if (req.headers['x-ledger'] !== 'read') return send(403,'{}');
      if (req.url==='/api/local') return send(200,JSON.stringify(await loadLocal()));
      if (req.url==='/api/sheet') return send(200,JSON.stringify(await loadCloud()));
      send(404,'{}');
    } catch { send(503,'{"error":"unavailable"}'); }
  });
}

async function main() {
  if (process.argv.includes('--sheet')) {
    process.stdout.write(JSON.stringify(await cloud()));
    return;
  }
  const open = () => {
    if (!process.argv.includes('--open')) return;
    const cmd = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    spawn(cmd,[origin+'/'],{detached:true,stdio:'ignore',windowsHide:true}).unref();
  };
  let pending;
  const server = serve(origin,()=>local(directory),()=> {
    pending ??= promisify(execFile)(process.execPath,[here,'--sheet'],{
      windowsHide:true,timeout:45000,maxBuffer:32*1024*1024
    }).then(({stdout})=>JSON.parse(stdout)).finally(()=>{pending=null;});
    return pending;
  });
  server.on('error',async err=>{
    if (err.code==='EADDRINUSE') {
      const status = await fetch(origin+'/health',{signal:AbortSignal.timeout(1500),redirect:'error'}).then(r=>r.json()).catch(()=>null);
      if (status?.app==='delivery-viewer') return open();
    }
    console.error('起動できません',err.code);
    process.exitCode=1;
  });
  server.listen(port,host,()=>{ console.log('Local: '+origin+'/'); open(); });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(()=>{ console.error('台帳の読み込みに失敗しました'); process.exitCode=1; });
}
