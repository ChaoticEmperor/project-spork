// every move, every joint, ours next to baked:  node compare/tools/all.cjs [out.json|-] [run,jump,…]
// gap = how far the two paths lie apart on average, whatever the timing (cm). Limbs are seen from the hips, hips, chest and head from an evenly gliding point.
const {open}=require('./page.cjs'),fs=require('fs');
// how long to watch (s) stands with each move in ACTS in ../main.js. This list is only for older versions of the page, which do not have it there
const SECONDS={stand:4,walk:4,run:3,sprint:3,start:2.6,stop:2.6,turn:2.6,jump:2.4,crouch:2.8},GAIT=['walk','run','sprint','start','stop'];
(async()=>{const out={},g=await open({w:200,h:200}),ACTS=await g.js('JSON.parse(JSON.stringify(pair.ACTS))'),which=process.argv[3]?.split(',')??Object.keys(ACTS);
for(const m of which){const A=ACTS[m],look=A.look??SECONDS[m],wx=A.go?.[0];await g.js(`pair.begin('${m}')`);await g.warm();await g.adv(A.gait&&A.warm&&!A.ends&&m!=='stop'||m==='stand'?1:.75);
 out[m]=await g.js(`(()=>{const P=pair,V=P.hero.pelvis.p.constructor,B=P.person.solver.bone,Q=P.person.solver.bone.head.q.constructor,M=P.baked.world[0].constructor,K=P.baked,N=${!!A.gait||GAIT.includes(m)};
const b=n=>B[n]||B[n+'_0'],I=n=>K.names.indexOf(n),who=[{at:n=>b(n).at.clone().applyQuaternion(b(n).q).add(b(n).p),to:n=>new V(0,0,1).applyQuaternion(new Q().copy(b(n).q))},{at:n=>new V().setFromMatrixPosition(K.world[I(n)]),to:n=>new V(0,0,1).transformDirection(new M().multiplyMatrices(K.world[I(n)],K.inverse[I(n)]))}];
const J={toes:['ball_l','ball_r'],feet:['foot_l','foot_r'],knees:['calf_l','calf_r'],hips:['pelvis'],chest:['spine_03'],head:['head'],shoulders:['upperarm_l','upperarm_r'],elbows:['lowerarm_l','lowerarm_r'],hands:['hand_l','hand_r']},F=['head','spine_03','pelvis','calf_l','calf_r','foot_l','foot_r'],D=180/Math.PI;
const R=who.map(()=>[]);for(let i=0;i<${look}*60;i++){__adv(1/60);who.forEach((w,k)=>{const r={p:{},f:{}};for(const j in J)for(const n of J[j])r.p[n]=w.at(n).toArray();const a=w.at('thigh_l').toArray(),c=w.at('thigh_r').toArray();r.h=a.map((x,q)=>(x+c[q])/2);for(const n of F)r.f[n]=w.to(n).toArray();R[k].push(r);});}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,span=a=>Math.max(...a)-Math.min(...a),cm=x=>Math.round(x*100);
const path=(R,n,glide)=>{const T=R.length,tm=(T-1)/2,d=R.reduce((a,_,t)=>a+(t-tm)**2,0),L=[0,2].map(q=>{const m0=mean(R.map(r=>r.h[q])),k=N?R.reduce((a,r,t)=>a+(t-tm)*(r.h[q]-m0),0)/d:0;return t=>m0+k*(t-tm)});return R.map((r,t)=>glide?[r.p[n][0]-L[0](t),r.p[n][1],r.p[n][2]-L[1](t)]:[r.p[n][0]-r.h[0],r.p[n][1],r.p[n][2]-r.h[2]]);};
const near=(A,B)=>mean(A.map(a=>Math.min(...B.map(b=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]))))),out={joints:{},normals:{}};
for(const j in J){const glide=['hips','chest','head'].includes(j);const X=J[j].map(n=>R.map(r=>path(r,n,glide)));out.joints[j]={gap:cm(mean(X.map(([a,b])=>(near(a,b)+near(b,a))/2))),ours:[${wx?'0,1,2':'2,1,0'}].map(q=>cm(mean(X.map(x=>span(x[0].map(p=>p[q])))))),baked:[${wx?'0,1,2':'2,1,0'}].map(q=>cm(mean(X.map(x=>span(x[1].map(p=>p[q]))))))};}
for(const n of F)out.normals[n]=R.map(r=>{const d=r.map(x=>Math.asin(Math.max(-1,Math.min(1,-x.f[n][1])))*D),t=r.map(x=>Math.atan2(x.f[n][0],x.f[n][2])*D);return [mean(d),span(d),span(t)].map(Math.round)});return out})()`);
 const o=out[m];console.log(`\n== ${m}   gap in cm: `+Object.entries(o.joints).map(([k,v])=>`${k} ${v.gap}`).join(', ')+`  | mean ${(Object.values(o.joints).reduce((a,v)=>a+v.gap,0)/9).toFixed(1)}`);
 for(const [k,v] of Object.entries(o.joints))console.log(`   ${k.padEnd(10)} along/up/side  ours ${v.ours.join('/').padEnd(12)} baked ${v.baked.join('/')}`);
 console.log('   normals down/nod/turn (deg)  '+['head','spine_03','pelvis'].map(n=>`${n.replace('spine_03','chest')} ${o.normals[n][0].join('/')} : ${o.normals[n][1].join('/')}`).join('  |  '));}
if(process.argv[2]&&process.argv[2]!=='-')fs.writeFileSync(process.argv[2],JSON.stringify(out));await g.close();})().catch(e=>{console.log(e.message);process.exit(1)});
