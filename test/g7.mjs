import { grid } from './grid.mjs'; import { scenario, go } from './scen.mjs';
const caps=[[[80,160],[250,500]],[[120,250],[250,500]],[[180,350],[250,500]],[[120,250],[180,350]],[[120,250],[350,700]]];
for(const c of caps){ console.log(JSON.stringify(c)); const setup=s=>{s.brain.legCap={walk:c[0],run:c[1]};};
 scenario('walk-run-walk',14,(t,i)=>go(i,t<3?1.2:t<8?3.4:1.2,0),{setup}); scenario('circle1.3',10,(t,i)=>go(i,1.3,t<2?0:(t-2)*0.8),{setup}); scenario('turn180 1.3',8,(t,i)=>go(i,1.3,t<3?0:Math.PI),{setup}); scenario('run 3.4',10,(t,i)=>go(i,3.4,0),{setup}); scenario('run 4.5',10,(t,i)=>go(i,4.5,0),{setup}); scenario('walk 1.5',10,(t,i)=>go(i,1.5,0),{setup}); }
