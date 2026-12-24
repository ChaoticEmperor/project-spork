import { grid } from './grid.mjs';
const S=[0.6,1.0,1.4];
grid('landSpeed',[0,0.25,0.5,0.8],(s,x)=>{s.brain.landSpeed=x;},S,12);
grid('Mw',[0.3,0.7,1.5,3],(s,x)=>{s.muscles.weights.Mtilt=s.muscles.weights.Myaw=x;},S,12);
grid('swingK',[[900,60],[600,49],[400,40],[1400,75]],(s,x)=>{s.brain.swingK={kp:x[0],kd:x[1]};},S,12);
grid('accMax',[25,35,60],(s,x)=>{s.brain.accMax=x;},S,12);
grid('Tmin',[0.05,0.07,0.1,0.13],(s,x)=>{s.brain.Tmin=x;},S,12);
