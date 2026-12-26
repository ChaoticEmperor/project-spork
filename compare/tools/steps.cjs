// Frame by frame: node compare/tools/steps.cjs [out.json] [back,sneak,…|all] [runs]
// Every move several times, 120 pictures a second, every joint, ours next to baked.
//   (step length = along the way he goes, step width = across it, a run with a fall counts as a fall and not for the averages)
//   walks       where and when each foot lands and lifts, steps a minute, step length and width, hips, head, chest, and
//               the whole stride cut into 20 pictures: at which one is a joint furthest from the baked one, and which way
//   one-offs    the list of steps with time and place, and when head, chest, hips and feet have turned
// Each run stands or walks a little longer first and gets a small nudge, so that it is not the same run again.
const {open}=require('./page.cjs'),fs=require('fs');
const JOINTS={toes:['ball_l','ball_r'],feet:['foot_l','foot_r'],knees:['calf_l','calf_r'],hips:['pelvis'],chest:['spine_03'],head:['head'],shoulders:['upperarm_l','upperarm_r'],elbows:['lowerarm_l','lowerarm_r'],hands:['hand_l','hand_r']};
const AT=[...new Set([...Object.values(JOINTS).flat(),'thigh_l','thigh_r'])],FACE=['head','spine_03','pelvis','foot_l','foot_r'],FPS=120,CUT=20,DEG=180/Math.PI;
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN,span=a=>Math.max(...a)-Math.min(...a),sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))},wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// one run, played in the page. Rows: t, joints, which way they face, which feet are on the floor
const film=(m,more,push)=>`(async()=>{const P=pair,B=()=>P.person.solver.bone,K=P.baked,V=P.hero.pelvis.p.constructor,b=n=>B()[n]||B()[n+'_0'],I=n=>K.names.indexOf(n),M=K.world[0].constructor,Q=P.hero.pelvis.q.constructor,v=new V(),R=[],A=P.ACTS['${m}'],fell=P.falls;
P.begin('${m}',${more});const nudge=()=>P.hero.push(new V(${push[0]},0,${push[1]}),'pelvis');let done=!A.warm;for(let i=0;i<4000&&P.warm>0;i++){if(!done&&P.warm<A.warm-1.5){nudge();done=true}__adv(1/60)}if(A.warm&&!A.ends)__adv(.5);
const r3=p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e4)/1e4),AT=${JSON.stringify(AT)},FACE=${JSON.stringify(FACE)};
const flat=[0,1].map(()=>[]);for(let i=0;i<${FPS}*(A.look+(A.warm&&!A.ends?2:0));i++){__adv(1/${FPS},${FPS});const h=P.hero;if(P.falls>fell)break;
 const o={p:AT.map(n=>r3(v.copy(b(n).at).applyQuaternion(b(n).q).add(b(n).p))),f:FACE.map(n=>r3(v.set(0,0,1).applyQuaternion(new Q().copy(b(n).q)))),on:h.gait.legs.map(l=>l.touch?1:0)};
 const k={p:AT.map(n=>r3(v.setFromMatrixPosition(K.world[I(n)]))),f:FACE.map(n=>r3(v.set(0,0,1).transformDirection(new M().multiplyMatrices(K.world[I(n)],K.inverse[I(n)])))),low:K.feet().map(S=>Math.min(...S.map(p=>p.now.y)))};
 R.push({t:P.time,o,k,st:h.gait.legs.map(l=>l.state[0]).join(''),com:r3(h.balance.com),hd:+h.heading.toFixed(3),mode:h.mode});}
return {R,falls:P.falls-fell,A:{go:A.go??[0,1],warm:!!A.warm&&!A.ends,turn:A.turn??0,gait:!!A.gait,ask:A.ask??0}}})()`;

const clean=(on,n=4)=>{on=on.slice();for(let i=0;i<on.length;){let e=i;while(e<on.length&&on[e]===on[i])e++;if(e-i<n&&i>0&&e<on.length)for(let j=i;j<e;j++)on[j]=on[i-1];i=e;}return on};
// positions as [along, up, left of the way he goes]
function view(run,k){const [x,z]=run.A.go,turn=p=>[p[0]*x+p[2]*z,p[1],p[0]*z-p[2]*x],i=n=>AT.indexOf(n),R=run.R;
 const P={};for(const n of AT)P[n]=R.map(r=>turn(r[k].p[i(n)]));P.hip=R.map((_,t)=>P.thigh_l[t].map((a,q)=>(a+P.thigh_r[t][q])/2));
 const F={};FACE.forEach((n,j)=>{F[n]={down:R.map(r=>Math.asin(Math.max(-1,Math.min(1,-r[k].f[j][1])))*DEG),yaw:R.map(r=>Math.atan2(r[k].f[j][0],r[k].f[j][2]))};let a=F[n].yaw;for(let t=1;t<a.length;t++)a[t]=a[t-1]+wrap(a[t]-a[t-1]);F[n].yaw=a.map(x=>x*DEG)});
 const line=[0,1].map(f=>.012+Math.min(0,...R.map(r=>r[k].low?.[f]??0)));      // (some clips push a foot a little into the floor: count from its lowest point)
 const on=[0,1].map(f=>clean(R.map(r=>r[k].low?+(r[k].low[f]<line[f]):r[k].on[f]))),ev=[];on.forEach((a,f)=>{for(let t=1;t<a.length;t++)if(a[t]!==a[t-1])ev.push({t,time:R[t].t,f,down:!!a[t]})});ev.sort((a,b)=>a.t-b.t);return {P,F,on,ev,T:R.map(r=>r.t),R}}

function walk(run,k){const {P,F,on,ev,T}=view(run,k),n=T.length,foot=f=>P[f?'foot_r':'foot_l'],lands=ev.filter(e=>e.down),lifts=ev.filter(e=>!e.down),o={},put=(a,x)=>(o[a]??=[]).push(x),cm=100;
 const tm=mean(T),D=T.reduce((a,t)=>a+(t-tm)**2,0),line=q=>{const m=mean(P.hip.map(p=>p[q])),s=T.reduce((a,t,i)=>a+(t-tm)*(P.hip[i][q]-m),0)/D;return [m,s]},[m0,s0]=line(0),[m2,s2]=line(2),side=P.hip.map((p,i)=>p[2]-m2-s2*(T[i]-tm));
 for(let i=1;i<lands.length;i++){const a=lands[i-1],b=lands[i];if(a.f===b.f)continue;const p=foot(a.f)[a.t],q=foot(b.f)[b.t];put('step length cm',(q[0]-p[0])*cm);put('step width cm',Math.abs(q[2]-p[2])*cm);put('step time s',b.time-a.time);put('steps a minute',60/(b.time-a.time));const u=run.R[b.t][k].p,X=n=>u[AT.indexOf(n)][0];put('landings with feet crossed, share',X('foot_l')<X('foot_r')?1:0)}
 for(const e of lands){const h=P.hip[e.t],p=foot(e.f)[e.t];put('lands ahead of hip cm',(p[0]-h[0])*cm);put('sole at landing deg (+ toes down)',F[e.f?'foot_r':'foot_l'].down[e.t]);const off=lifts.find(x=>x.f===e.f&&x.t>e.t);if(off){const d=foot(e.f)[off.t];put('lifts behind hip cm',(P.hip[off.t][0]-d[0])*cm);put('on the floor s',off.time-e.time);let sl=0,w=P[e.f?'ball_r':'ball_l'];for(let t=e.t;t<off.t;t++)sl+=Math.hypot(w[t+1][0]-w[t][0],w[t+1][2]-w[t][2]);put('toe joint slides cm',sl*cm);
  const nx=lands.find(x=>x.f===e.f&&x.t>off.t);if(nx){const y=foot(e.f).slice(off.t,nx.t).map(p=>p[1]);put('ankle lift cm',(Math.max(...y)-foot(e.f)[Math.round((e.t+off.t)/2)][1])*cm);const kn=t=>{const a=P[e.f?'thigh_r':'thigh_l'][t],b=P[e.f?'calf_r':'calf_l'][t],c=foot(e.f)[t],u=a.map((x,q)=>x-b[q]),v=c.map((x,q)=>x-b[q]);return 180-Math.acos(u.reduce((s,x,q)=>s+x*v[q],0)/Math.hypot(...u)/Math.hypot(...v))*DEG};let s=[],w=[];for(let t=e.t;t<nx.t;t++)(t<off.t?s:w).push(kn(t));put('knee least bent standing deg',Math.min(...s));put('knee most bent in the air deg',Math.max(...w));put('knee at landing deg',s[0])}}}
 put('speed m/s',s0);put('hip height cm',mean(P.hip.map(p=>p[1]))*cm);put('hips up and down cm',(() => {const a=[];for(let i=2;i<lands.length;i++)a.push(span(P.hip.slice(lands[i-2].t,lands[i].t).map(p=>p[1])));return mean(a)*cm})());put('hips wander sideways cm',span(side)*cm);
 {const v=[];for(let i=2;i<lands.length;i+=1){const a=lands[i-2],b=lands[i];v.push((P.hip[b.t][0]-P.hip[a.t][0])/(b.time-a.time))}put('speed from stride to stride m/s',span(v))}
 for(const [n,l] of [['head','head'],['spine_03','chest'],['pelvis','hips']]){put(l+' looks down deg',mean(F[n].down));put(l+' nods deg',span(F[n].down));put(l+' turns deg',span(F[n].yaw))}
 put('both feet down share',on[0].filter((x,i)=>x&&on[1][i]).length/n);put('both in the air share',on[0].filter((x,i)=>!x&&!on[1][i]).length/n);
 // the stride in CUT pictures, from left landing to left landing
 const L=lands.filter(e=>e.f===0),S=[];for(let i=1;i<L.length;i++){const a=L[i-1].t,b=L[i].t;if((b-a)/FPS<.4)continue;S.push(Object.fromEntries(Object.values(JOINTS).flat().map(j=>{const glide=['pelvis','spine_03','head'].includes(j);return [j,Array.from({length:CUT},(_,c)=>{const t=a+(b-a)*c/CUT,i0=Math.floor(t),f=t-i0,p=P[j][i0].map((x,q)=>x+(P[j][i0+1][q]-x)*f);if(glide){const tt=T[i0]+f/FPS;return [p[0]-m0-s0*(tt-tm),p[1],p[2]-m2-s2*(tt-tm)]}const h=P.hip[i0].map((x,q)=>x+(P.hip[i0+1][q]-x)*f);return [p[0]-h[0],p[1],p[2]-h[2]]})]})))}
 return {o,S}}

function once(run,k){const {P,F,ev,T,R}=view(run,k),GO=.8,h0=P.hip[T.findIndex(t=>t>=GO)],o={steps:ev.filter(e=>e.time>GO-.05).map(e=>{const p=P[e.f?'foot_r':'foot_l'][e.t],h=P.hip[e.t];return `${(e.time-GO).toFixed(2)}${'LR'[e.f]}${e.down?'↓':'↑'}`+(e.down?`(${[p[0]-h0[0],p[2]-h0[2]].map(x=>Math.round(x*100)).join(',')})`:'')}).join(' ')};
 const at=(a,x,d)=>{const i=a.findIndex((v,i)=>T[i]>GO&&(x>0?v>=x:v<=x));return i<0?null:+(T[i]-GO).toFixed(2)};
 if(run.A.turn){const D=run.A.turn*DEG;for(const [n,l] of [['head','head'],['spine_03','chest'],['pelvis','hips'],['foot_l','left foot'],['foot_r','right foot']]){const a=F[n].yaw,end=a.at(-1);o[l]=`10% ${at(a,D*.1)} 50% ${at(a,D*.5)} 90% ${at(a,D*.9)}  most ${Math.round(D>0?Math.max(...a):Math.min(...a))}°, at the end ${Math.round(end)}°`}}
 const i=T.map((t,i)=>i).filter(i=>T[i]>GO),x=i.map(i=>P.hip[i][0]-h0[0]),y=i.map(i=>P.hip[i][2]-h0[2]);o.back=Math.round(-Math.min(0,...x)*100);o.aside=`${Math.round(Math.min(...y)*100)}…${Math.round(Math.max(...y)*100)}`;
 if(run.A.gait&&!run.A.warm){const w=12,v=i.slice(w,-w).map(i=>[T[i]-GO,(P.hip[i+w][0]-P.hip[i-w][0])/(2*w/FPS)]);o['m after 1, 2 s']=[1,2].map(s=>x[Math.min(x.length-1,Math.round(s*FPS))].toFixed(2)).join(', ');o['reaches half / 90% of the speed after s']=[.5,.9].map(q=>v.find(a=>a[1]>=q*run.A.ask)?.[0].toFixed(2)??'never').join(' / ')}
 const lo=i.map(i=>P.hip[i][1]);o['hips lowest, highest cm']=[Math.min(...lo),Math.max(...lo)].map(a=>Math.round(a*100)).join(', ');for(const [n,l] of [['head','head'],['spine_03','chest']])o[l+' nods deg']=Math.round(span(i.map(i=>F[n].down[i])));return o}

(async()=>{const g=await open({w:120,h:120}),runs=+(process.argv[4]??5),all=await g.js('Object.keys(pair.ACTS)'),which=!process.argv[3]||process.argv[3]==='all'?all.filter(k=>k!=='stand'):process.argv[3].split(','),out={};
for(const m of which){const R=[];for(let i=0;i<runs;i++){const a=i*2.4;R.push(await g.js(film(m,+(i*.37).toFixed(2),i?[8*Math.cos(a),8*Math.sin(a)].map(x=>+x.toFixed(2)):[0,0])))}
 const falls=R.reduce((a,r)=>a+r.falls,0);console.log(`\n═══ ${m}: ${runs} runs, falls ${falls}`);
 if(R[0].A.warm){const fine=R.filter(r=>!r.falls);if(!fine.length){console.log('   fell every time');continue}
  const [o,b]=['o','k'].map(k=>fine.map(r=>walk(r,k))),all=(w,l)=>w.flatMap(r=>r.o[l]??[]);const row={};
  for(const l of new Set([...o,...b].flatMap(r=>Object.keys(r.o)))){const x=all(o,l),y=all(b,l);row[l]=[mean(x),sd(x),mean(y)];const f=v=>Number.isFinite(v)?v.toFixed(Math.abs(v)<3?2:0):'-';console.log(`   ${l.padEnd(36)}ours ${f(row[l][0]).padStart(6)} ±${f(row[l][1]).padEnd(5)} baked ${f(row[l][2]).padStart(6)}`)}
  const worst=[];console.log('   joint: gap at the same moment of the stride, mean / worst (cm), at which part of the stride (0 = left foot lands), ours minus baked there [ahead, up, left]');
  for(const j in JOINTS)for(const n of JOINTS[j]){const A=[o,b].map(w=>Array.from({length:CUT},(_,c)=>[0,1,2].map(q=>mean(w.flatMap(r=>r.S.map(s=>s[n][c][q])))))),d=A[0].map((p,c)=>p.map((x,q)=>(x-A[1][c][q])*100)),l=d.map(v=>Math.hypot(...v)),w=l.indexOf(Math.max(...l));
   const vary=mean(Array.from({length:CUT},(_,c)=>Math.hypot(...[0,1,2].map(q=>sd(o.flatMap(r=>r.S.map(s=>s[n][c][q])))))))*100;worst.push({n,mean:mean(l),worst:l[w],at:w/CUT,d:d[w],vary,frames:d});console.log(`   ${n.padEnd(12)}${mean(l).toFixed(0).padStart(3)} /${l[w].toFixed(0).padStart(3)}  at ${(w/CUT).toFixed(2)}  [${d[w].map(x=>x.toFixed(0)).join(', ')}]   differs from stride to stride by ${vary.toFixed(1)}`)}
  out[m]={row,worst};}
 else{out[m]=R.map(r=>['o','k'].map(k=>once(r,k)));out[m].forEach((r,i)=>{if(i===0){console.log('   baked');for(const l in r[1])console.log(`      ${l}: ${r[1][l]}`)}console.log(`   ours, run ${i+1}`);for(const l in r[0])console.log(`      ${l}: ${r[0][l]}`)})}
 if(process.argv[2]&&process.argv[2]!=='-')fs.writeFileSync(process.argv[2],JSON.stringify(out));}
const bad=g.log.filter(l=>/PAGEERR|404/.test(l));if(bad.length)console.log(bad);await g.close();})().catch(e=>{console.log(e.stack);process.exit(1)});
