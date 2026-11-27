// Reproduce from repository root: node docs/video-source/capture.mjs
// Uses existing Playwright; no installs/downloads. Actual 0.5.0 web/service modules.
// All provider/config data are fictional. Only loopback browser requests allowed.
// Sandbox retained under OS temp for audit; no user configuration is read.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync,exec} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(exec);
import {createService} from '../../server/service.mjs';
const require=createRequire(import.meta.url);
let playwright;
try { playwright = process.env.PLAYWRIGHT_MODULE || require.resolve('playwright'); }
catch { playwright = '/tmp/pwcheck/node_modules/playwright'; }
const {chromium}=require(playwright);
const out=resolve('docs/video-source/assets'); mkdirSync(out,{recursive:true});
const sandbox=mkdtempSync(join(tmpdir(),'magpie-video-safe-'));
const env={PATH:process.env.PATH,HOME:sandbox,XDG_CONFIG_HOME:join(sandbox,'.config'),XDG_CACHE_HOME:join(sandbox,'.cache'),CLAUDE_CONFIG_DIR:join(sandbox,'.claude')};
mkdirSync(env.CLAUDE_CONFIG_DIR,{recursive:true});
const original={statusLine:{type:'command',command:"printf 'Claude Code · demo project'"}};
writeFileSync(join(env.CLAUDE_CONFIG_DIR,'settings.json'),JSON.stringify(original,null,2));
const now=Date.now();
const data=[
 {provider:'codex',name:'Codex',kind:'subscription',user:'demo@example.invalid',plan:'pro',windows:[{name:'5 hours',used:32,remaining:68,resetsAt:new Date(now+3*3600000).toISOString()},{name:'Weekly',used:58,remaining:42,resetsAt:new Date(now+3*86400000).toISOString()}]},
 {provider:'zcode',name:'ZCode',kind:'subscription',user:'studio@example.invalid',windows:[{name:'5 hours',used:18,remaining:82},{name:'Weekly',used:46,remaining:54}]},
 {provider:'ollama-cloud',name:'Ollama Cloud',kind:'subscription',user:'local@example.invalid',windows:[{name:'Monthly',used:24,remaining:76}]}
].map(q=>({...q,readAt:new Date(now).toISOString()}));
const gateway=createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(req.url.startsWith('/v1/magpie/quotas')?{object:'list',data}:{name:'magpie',version:'fixture'}));});
await new Promise(r=>gateway.listen(0,'127.0.0.1',r));env.MAGPIE_ADDR=`127.0.0.1:${gateway.address().port}`;
const svc=await createService({env,port:0}).start();
const api=async(path,body)=>{const r=await fetch(new URL(path,svc.url),{method:body?'POST':'GET',headers:{'content-type':'application/json'},body:body&&JSON.stringify(body)}); const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j));return j;};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const context=await browser.newContext({viewport:{width:420,height:900},deviceScaleFactor:3,colorScheme:'light',locale:'zh-CN'});
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 const page=await context.newPage();
 const state=await api('/api/state');const slugs=state.accounts.map(a=>a.slug);await api('/api/selection',{slugs});
 for(const style of ['card','glass','compact','list']){
  await api('/api/settings',{style});await page.goto(svc.url);await page.locator('.account').first().waitFor();await page.evaluate(()=>document.fonts.ready);
  await page.locator('#panel').screenshot({path:join(out,`${style}.png`)});console.log(`captured ${style}.png`);
 }
 await api('/api/settings',{style:'card'});
 await page.setViewportSize({width:880,height:1100});await page.goto(new URL('settings',svc.url).href);await page.locator('#settings-controls:not([disabled])').waitFor();
 await page.locator('#panel').screenshot({path:join(out,'settings.png')});
 // Execute append and replace wrappers and verify restore against original settings.
 const runs=[];
 for(const mode of ['statusline','replace']){
  await api('/api/hud',{mode,slugs:slugs.slice(0,2)});
  const settings=JSON.parse(readFileSync(join(env.CLAUDE_CONFIG_DIR,'settings.json')));
  const child=execute(settings.statusLine.command,{env,encoding:'utf8'});child.child.stdin.end('{}');
  const result=await child;runs.push({mode,output:result.stdout});
 }
 await api('/api/hud',{mode:'off'});
 const restored=JSON.parse(readFileSync(join(env.CLAUDE_CONFIG_DIR,'settings.json')));if(JSON.stringify(restored)!==JSON.stringify(original))throw Error('restore mismatch');
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const ansi=s=>escape(s).replace(/\x1b\[(\d+)m/g,(_,n)=>n==='0'?'</span>':`<span style="color:${({31:'#ff8f91',32:'#9cdeb3',33:'#f3d791'})[n]||'#ececf3'}">`);
 const terminal=await browser.newPage({viewport:{width:1100,height:480},deviceScaleFactor:2});
 await terminal.setContent(`<html><meta charset="utf-8"><style>body{margin:0;padding:38px;background:#15161c;color:#e7e7ee;font:17px/1.8 ui-monospace,Menlo,monospace}h1{font:19px -apple-system,sans-serif;color:#adb4d7;margin:0 0 24px}p{color:#9299b7;margin:18px 0 5px}pre{margin:0;white-space:pre-wrap}small{display:block;color:#82899e;margin-top:28px}</style><h1>Claude Code · Magpie quota statusline</h1>${runs.map(r=>`<p>$ ${r.mode==='statusline'?'append to existing statusline':'replace existing statusline'}</p><pre>${ansi(r.output)}</pre>`).join('')}<p>$ restore original statusline</p><pre>${escape(spawnSync(original.statusLine.command,{shell:true,env,encoding:'utf8'}).stdout)}</pre><small>Fixture accounts · actual wrapper output · isolated local gateway</small></html>`);
 await terminal.screenshot({path:join(out,'statusline.png')});
 writeFileSync(join(out,'capture-evidence.json'),JSON.stringify({version:'0.5.0',fixture:true,network:'loopback only',captures:['card','glass','compact','list','settings','statusline'],wrapperRuns:runs,restoreVerified:true},null,2));
 console.log('all captures ready; append/replace executed; restore verified');
}finally{await browser.close();await svc.stop();await new Promise(r=>gateway.close(r));}
