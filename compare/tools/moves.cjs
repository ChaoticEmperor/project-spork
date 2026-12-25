// both ankles and hips through one-off moves, ours and baked, 120 pictures a second
const {open}=require('./page.cjs');const fs=require('fs');(async()=>{const g=await open({w:200,h:200});const out={};
for(const [m,T] of process.argv[3].split(',').map(x=>x.split(':'))){await g.js(`pair.begin('${m}')`);await g.warm();
out[m]=await g.js(`(()=>{const P=pair,V=P.hero.pelvis.p.constructor,B=P.person.solver.bone,R=[];const ours=n=>{const b=B[n]||B[n+'_0'];return b.at.clone().applyQuaternion(b.q).add(b.p)},theirs=n=>new V().setFromMatrixPosition(P.baked.world[P.baked.names.indexOf(n)]);
const row=J=>['pelvis','foot_l','foot_r','ball_l','ball_r','head'].map(n=>{const p=J(n);return [p.x,p.y,p.z]});for(let i=0;i<${T}*120;i++){__adv(1/120,120);R.push({t:P.time,o:row(ours),b:row(theirs),touch:P.hero.gait.legs.map(l=>l.touch?1:0),side:P.hero.gait.legs.map(l=>l.side)});}return R})()`);}
fs.writeFileSync(process.argv[2],JSON.stringify(out));await g.close();})().catch(e=>{console.log(e.message);process.exit(1)})
