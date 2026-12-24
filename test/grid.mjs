import { trial, fmt } from './sweep.mjs';
export function grid(name, values, apply, speeds=[0.6,1.2,1.6], T=12){ for(const x of values){ const out=speeds.map(v=>fmt(trial({speed:v,T,setup:s=>apply(s,x)}))); console.log(name,JSON.stringify(x),'\n   '+out.join('\n   ')); } }
