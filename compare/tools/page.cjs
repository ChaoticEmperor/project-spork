// opens the comparison page in headless Chrome and turns its clock by hand
const { chromium } = require('playwright'); const fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.env.PAGE_ROOT||path.join(__dirname,'../..')),NM=path.join(__dirname,'../../node_modules');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'};
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'";
const INIT=`window.__raf=[];window.__t=performance.now();if(!window.__REAL){window.requestAnimationFrame=f=>(window.__raf.push(f),window.__raf.length);window.cancelAnimationFrame=()=>{};}
window.__adv=(sec,fps=60)=>{const n=Math.max(1,Math.round(sec*fps));for(let i=0;i<n;i++){window.__t+=1000/fps;const q=window.__raf;window.__raf=[];for(const f of q)f(window.__t);}};`;
async function open({w=360,h=740,scale=1,real=false}={}){
 const br=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const cx=await br.newContext({viewport:{width:w,height:h},deviceScaleFactor:scale,hasTouch:true,isMobile:true});const p=await cx.newPage(),log=[];
 p.on('console',m=>log.push(m.type()+': '+m.text()));p.on('pageerror',e=>log.push('PAGEERROR '+e));
 await p.route('**/*',r=>{const u=r.request().url().split('?')[0];let f;if(u.startsWith('http://game.test/')){f=path.join(ROOT,u.slice(17));if(f.endsWith('/'))f+='index.html';}
  else if(u.includes('/npm/'))f=path.join(NM,u.split('/npm/')[1].replace(/@[\d.]+\//,'/'));else {log.push('BLOCKED '+u);return r.abort();}
  if(!fs.existsSync(f)){log.push('404 '+u);return r.fulfill({status:404,body:''});}
  r.fulfill({status:200,contentType:T[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f),headers:{'access-control-allow-origin':'*','content-security-policy':CSP}});});
 await p.addInitScript((real?'window.__REAL=1;':'')+INIT);await p.goto('http://game.test/compare/index.html');await (async()=>{for(let i=0;i<300;i++){if(await p.evaluate(()=>!!window.pair))return;await new Promise(r=>setTimeout(r,200));}throw new Error('the page did not start');})().catch(e=>{console.log(log);throw e});
 const c=await cx.newCDPSession(p);
 return {br,p,c,log,adv:(s,f)=>p.evaluate(([s,f])=>__adv(s,f),[s,f]),js:e=>p.evaluate(e),tap:s=>p.tap(s),shot:f=>p.screenshot({path:f}),warm:async()=>{for(let i=0;i<600&&await p.evaluate(()=>pair.warm>0);i++)await p.evaluate(()=>__adv(1/60));},close:()=>br.close()};}
module.exports={open};
