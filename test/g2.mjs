import { grid } from './grid.mjs';
grid('pelvisHeight',[true,false],(s,x)=>{s.muscles.pelvisHeight=x;s.muscles.weights.Mtilt=s.muscles.weights.Myaw=0.7;});
grid('landSpeed',[0,0.25,0.5],(s,x)=>{s.muscles.pelvisHeight=false;s.brain.landSpeed=x;s.muscles.weights.Mtilt=s.muscles.weights.Myaw=0.7;});
grid('trunk',[[60,15,14],[60,15,30],[100,20,14],[100,20,30],[150,25,40]],(s,x)=>{s.muscles.pelvisHeight=false;s.brain.trunkGain.kp=x[0];s.brain.trunkGain.kd=x[1];s.brain.trunkGain.cap=x[2];s.muscles.weights.Mtilt=s.muscles.weights.Myaw=0.7;});
