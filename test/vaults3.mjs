import { vt } from './vaults2.mjs';
for (const [k,vals] of Object.entries({steady:[0,0.3,0.5,0.8],twoFeet:[1.9,9],over:[0.5,0.56],lean:[0,0.15,0.35]})) for (const x of vals) console.log(k,x,vt(V=>{V[k]=x;}));
