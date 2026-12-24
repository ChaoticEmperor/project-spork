import { scenario, go } from './scen.mjs';
let ok=0,n=0; for (const top of [0.7,0.9,1.05]) for (const v of [2.6,3.2,4.0]) for (const z of [6.0,6.35,6.7]) { const r=scenario('v',6.5,(t,i,s)=>{go(i,v,0); if(t>1&&!s.vd&&s.brain.skills.vault.wants()){i.jump=true;s.vd=1;} const e=s.brain.events; },{quiet:true,keep:true,boxes:[{p:[0,top/2,z],s:[4,top,0.35]}]}); const good=r.fell===null&&r.pos.z>z+0.8; ok+=good; n++; if(process.argv[2]) console.log(top,v,z,good?'ok':'--','z',r.pos.z.toFixed(1),'fell',r.fell?.toFixed(2)??'no',r.sim.brain.mode); }
console.log('vaults',ok+'/'+n);
