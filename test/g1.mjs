import { grid } from './grid.mjs';
grid('Mw',[2,0.7,0.3,0.15],(s,x)=>{s.muscles.weights.Mtilt=x;s.muscles.weights.Myaw=x;});
