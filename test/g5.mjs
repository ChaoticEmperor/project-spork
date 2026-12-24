import { grid } from './grid.mjs';
const S=[2.6,3.4,4.5];
grid('air',[4,12,25],(s,x)=>{s.brain.runAcc.air=x;},S,8);
grid('trunk',[[60,15,30],[120,22,70],[200,28,120]],(s,x)=>{s.brain.runTrunk={kp:x[0],kd:x[1],cap:x[2]};},S,8);
grid('footK',[0.02,0.05,0.08,0.12],(s,x)=>{s.brain.runFoot.k=x;},S,8);
