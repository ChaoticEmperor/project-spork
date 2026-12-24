import { scenario, go } from './scen.mjs';
const list=[['t90@1.3',8,(t,i)=>go(i,1.3,t<3?0:Math.PI/2)],['t180@1.3',8,(t,i)=>go(i,1.3,t<3?0:Math.PI)],['c@1.3',10,(t,i)=>go(i,1.3,t<2?0:(t-2)*0.8)],['c@0.8',10,(t,i)=>go(i,0.8,t<2?0:(t-2)*0.8)],['t90@2.6',8,(t,i)=>go(i,2.6,t<3?0:Math.PI/2)],['c@2.6',8,(t,i)=>go(i,2.6,t<3?0:(t-3)*0.6)],['c@3.4',8,(t,i)=>go(i,3.4,t<3?0:(t-3)*0.5)]];
export function suite(label,setup){ let ok=0,out=[]; for(const [n,T,f] of list){const r=scenario(n,T,f,{setup,quiet:true}); if(r.fell===null)ok++; out.push(n+':'+(r.fell===null?'ok':r.fell.toFixed(1))+' '+Math.max(r.maxPitch,r.maxRoll).toFixed(2));} console.log(label,ok+'/'+list.length,out.join(' | ')); }
if(process.argv[1].endsWith('g8.mjs')) for(const x of [0.5,1,1.5,2]) suite('lead '+x,s=>{s.brain.turnLead=x;});
