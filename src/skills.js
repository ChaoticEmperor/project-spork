import { Vector3, Quaternion } from 'three';
export class Jump { constructor(b){this.b=b;} start(){} leap(){} tick(){} }
export class Vault { constructor(b){this.b=b;} wants(){return false;} start(){} tick(){} }
export class Fall { constructor(b){this.b=b;} start(){ this.b.mode='fall'; for(const p of this.b.rig.parts) p.torque.set(0,0,0); this.b.rig.applyTorques(); for(const p of this.b.rig.parts) this.b.rig.setTone(p,8,2); } tick(){} }
