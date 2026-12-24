import { makeSim, run, fallen, saveFilm } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||3, dur=+process.argv[4]||1.0, n=+process.argv[5]||24, out=process.argv[6]||'/tmp/f.json';
const sim=makeSim(); run(sim,0.5); const go=(t,s)=>s.brain.input.move.set(0,0,speed);
run(sim,t0,{onTick:go}); run(sim,dur,{onTick:go,record:n/dur}); saveFilm(sim,out); console.log('fallen',fallen(sim));
