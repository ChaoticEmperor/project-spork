// pitch of head and chest against the horizon, + = looking down. Ours next to baked, compared with how each stands
const {open}=require('./page.cjs');(async()=>{const g=await open({w:300,h:300});
for(const m of ['stand','walk','run','sprint']){await g.js(`pair.begin('${m}')`);await g.warm();await g.adv(1);
const r=await g.js(`(()=>{const P=pair,h=P.hero,B=P.person.solver.bone,V=h.pelvis.p.constructor,D=180/Math.PI,S={};
const add=(k,v)=>(S[k]??=[]).push(v);const pit=(a,b)=>{const d=b.clone().sub(a);return Math.atan2(d.z,d.y)*D};
const W=n=>P.baked.world[P.baked.names.indexOf(n)],hn=P.baked.names.find(n=>/^head$/i.test(n)),nn=P.baked.names.find(n=>/neck/i.test(n)),sp=P.baked.names.filter(n=>/spine/i.test(n)).pop();
const bone=n=>B[n]||B[n+'_0'];const axis=m=>{const e=m.elements;return [Math.atan2(-e[9],Math.hypot(e[8],e[10]))*D,Math.atan2(e[6],e[5])*D]};
for(let i=0;i<240;i++){__adv(1/60);const q=bone(hn).q,z=new V(0,1,0).applyQuaternion(q),t=axis(W(hn));add('ours head',Math.atan2(z.z,z.y)*D);add('baked head',t[1]);const p=h.rig.byName.head.q,u=new V(0,0,1).applyQuaternion(p);add('ours physical gaze',Math.asin(-u.y)*D);}
return Object.fromEntries(Object.entries(S).map(([k,a])=>[k,[a.reduce((x,y)=>x+y)/a.length,Math.min(...a),Math.max(...a)].map(x=>+x.toFixed(1))]))})()`);console.log(m,JSON.stringify(r));}
await g.close();})().catch(e=>{console.log(e.message);process.exit(1)})
