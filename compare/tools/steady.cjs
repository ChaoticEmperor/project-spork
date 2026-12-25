// a point on the ankle and on the ball of both feet, 120 pictures a second: where is it, seen from the hips and over the ground?
const {open}=require('./page.cjs');const fs=require('fs');(async()=>{const g=await open({w:240,h:240});const out={};
for(const m of process.argv[3].split(',')){await g.js(`pair.begin('${m}')`);await g.warm();await g.adv(1);
out[m]=await g.js(`(()=>{const P=pair,V=P.hero.pelvis.p.constructor,B=P.person.solver.bone,R=[];
const ours=n=>{const b=B[n]||B[n+'_0'];return b.at.clone().applyQuaternion(b.q).add(b.p)},theirs=n=>new V().setFromMatrixPosition(P.baked.world[P.baked.names.indexOf(n)]);
const row=J=>['pelvis','thigh_l','calf_l','foot_l','ball_l','thigh_r','calf_r','foot_r','ball_r'].map(n=>{const p=J(n);return [p.z,p.y,p.x]});
for(let i=0;i<720;i++){__adv(1/120,120);const L=P.hero.gait.legs;R.push({t:i/120,o:row(ours),b:row(theirs),rate:P.bake.rate,bz:P.bake.z,com:P.hero.balance.com.z,cy:P.hero.balance.com.y,touch:L.map(l=>l.touch?1:0),side:L.map(l=>l.side),st:L.map(l=>l.state)});}return R})()`);}
fs.writeFileSync(process.argv[2],JSON.stringify(out));console.log(Object.keys(out),g.log.filter(l=>/PAGEERR/.test(l)));await g.close();})().catch(e=>{console.log(e.message);process.exit(1)})
