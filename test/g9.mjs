import { suite } from './g8.mjs';
for(const long of [0.08,0.03,-0.03,-0.08]) for(const ms of [0.46,0.55]) suite('long '+long+' ms '+ms,s=>{s.brain.cross.long=long;s.brain.maxStep.walk=ms;s.brain.cross.run=Math.min(0,long);});
