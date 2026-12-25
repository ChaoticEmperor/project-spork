// Turning on the spot, measured: how many steps, how soon head, chest, hips and feet face the new way, and does he stand still again?
//   node test/spot.mjs <first seed> <how many> '{"TURN.step":0.36}' 45,90,135,178   (90@1.35 = he walks off that way at 1.35 m/s; VERB=1 prints every run)
const [,,F0='1',N0='12',js='{}',which='45,90,135,178']=process.argv;const N=+N0;
const {makeSim,run,fallen,Vector3}=await import('./harness.mjs');const C=await import('../src/config.js');const {random}=await import('./situations.mjs');
for(const [k,v] of Object.entries(JSON.parse(js))){const p=k.split('.');let o=C;while(p.length>1)o=o[p.shift()];o[p[0]]=v;}
const D=57.2958,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),yaw=q=>{const f=new Vector3(0,0,1).applyQuaternion(q);return Math.atan2(f.x,f.z)};
const q=(a,p)=>{a=a.filter(x=>x!=null&&!Number.isNaN(x)).sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:NaN};
for(const c of which.split(',')){const [deg,sp]=c.split('@').map(Number);const R=[];
 for(let k=+F0;k<+F0+N;k++){const r=random(k*7919+Math.round(deg)),s=makeSim(),b=s.brain,_=(b.rest.seed=k*977+13),sg=k%2?1:-1,h=sg*deg/D,P=b.rig.byName;run(s,2.2+r()*4);
  const t0=b.time,p0=b.balance.com.clone(),o={k,sg,steps:0,extra:0,late:0,fall:null,tilt:0,drift:0,over:0};const st=b.gait.legs.map(L=>L.state==='swing');let still=null,calm=0,last=0;
  const hd={head:.35,chest:.3,pelvis:.25};
  run(s,sp?4:4.5,{onTick:(t)=>{t-=t0;b.input.heading=h;if(sp)b.input.move.set(Math.sin(h)*sp,0,Math.cos(h)*sp);else b.input.move.set(0,0,0);
   b.gait.legs.forEach((L,i)=>{const w=L.state==='swing';if(st[i]&&!w&&t>0){o.steps++;last=t;(o.land??=[]).push(+t.toFixed(2));if(t>3)o.extra++;}st[i]=w;});
   for(const n in hd){const e=wrap(h-yaw(P[n].q));if(o[n]==null&&Math.abs(e)<hd[n])o[n]=t;const w=Math.abs(P[n].w.y)*D;if(t<2)(o['pk_'+n]=Math.max(o['pk_'+n]??0,w));if(n==='pelvis'&&t<3)o.over=Math.max(o.over,-e*sg*D);if(n==='head'&&o.first==null&&Math.abs(wrap(h-yaw(P.head.q)))<.7*Math.abs(h))o.first=t;}
   const V=b.balance.vel,v=Math.hypot(V.x,V.z);const u=new Vector3(0,1,0).applyQuaternion(P.chest.q);const l=new Vector3(Math.cos(yaw(P.chest.q)),0,-Math.sin(yaw(P.chest.q)));if(t<3)o.tilt=Math.max(o.tilt,Math.abs(Math.asin(u.dot(l)))*D);
   const d=b.balance.com.clone().sub(p0);d.y=0;if(t<3)o.drift=Math.max(o.drift,d.length());o.end=d.length();
   if(v<.07&&b.mode==='stand'&&!st[0]&&!st[1])calm+=1/240;else{calm=0;still=null;}if(calm>.25&&still==null)still=t-.25;
   if(sp){const go=V.x*Math.sin(h)+V.z*Math.cos(h);if(o.go==null&&go>.7*sp)o.go=t;if(o.gone==null&&d.x*Math.sin(h)+d.z*Math.cos(h)>.4){o.gone=t;o.st=o.steps;}o.side=Math.max(o.side??0,Math.abs(d.x*Math.cos(h)-d.z*Math.sin(h)));}
   if(o.fall==null&&fallen(s))o.fall=+t.toFixed(2);}});
  o.feet=last;o.still=still;const [A,B]=b.gait.legs,e=A.ankle.clone().sub(B.ankle);o.wide=e.dot(b.left);o.ahead=Math.abs(e.dot(b.fwd));o.out=[A,B].map(L=>Math.round(wrap(yaw(L.foot.q)-h)*L.side*D));o.relaxed=still!=null&&o.wide>.17&&o.wide<.33&&o.ahead>.1&&o.ahead<.34&&Math.max(...o.out)<42&&Math.min(...o.out)>-8;o.herr=Math.round(wrap(b.heading-h)*D);
  R.push(o);s.world.free();if(process.env.VERB)console.log(JSON.stringify(o,(k,v)=>typeof v==='number'?+v.toFixed(2):v));}
 const g=(f,d=2)=>`${q(R.map(f),.5).toFixed(d)}(${q(R.map(f),.9).toFixed(d)})`;const S={};R.forEach(o=>S[sp?o.st:o.steps]=(S[sp?o.st:o.steps]??0)+1);
 console.log(c.padEnd(8),'n',N,'falls',R.filter(o=>o.fall!=null).length,'steps',g(o=>sp?o.st:o.steps,0),JSON.stringify(S),'| look',g(o=>o.first),'head',g(o=>o.head),'chest',g(o=>o.chest),'hips',g(o=>o.pelvis),'feet',g(o=>o.feet),sp?`go ${g(o=>o.go)} 0.4m ${g(o=>o.gone)} side ${g(o=>o.side)}`:`still ${g(o=>o.still)} never ${R.filter(o=>o.still==null).length} relaxed ${R.filter(o=>o.relaxed).length} drift ${g(o=>o.drift)}`,'tilt',g(o=>o.tilt,0),'peak head/hips',g(o=>o.pk_head,0),g(o=>o.pk_pelvis,0),'past',g(o=>o.over,0));}
