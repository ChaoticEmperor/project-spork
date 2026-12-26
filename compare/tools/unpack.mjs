// The clips of Mesh2Motion are packed (meshopt). This writes plain copies that Python can read.
// node compare/tools/unpack.mjs <folder with the packed .glb files> <new folder for the plain copies>
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder as D } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

await D.ready;
const [from, to] = process.argv.slice(2);
if (!to) { console.error('usage: unpack.mjs <packed folder> <new folder>'); process.exit(2); }
fs.mkdirSync(to, { recursive: true });
const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, fill)]);
for (const file of fs.readdirSync(from).filter((f) => f.endsWith('.glb'))) {
  const raw = fs.readFileSync(path.join(from, file)), n = raw.readUInt32LE(12);
  const J = JSON.parse(raw.subarray(20, 20 + n)), bin = raw.subarray(28 + n), out = [];
  let at = 0;
  for (const v of J.bufferViews) {
    const e = v.extensions?.EXT_meshopt_compression; let b;
    if (e) {
      b = new Uint8Array(e.count * e.byteStride);
      D.decodeGltfBuffer(b, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter);
    } else b = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    b = pad(Buffer.from(b), 0);
    delete v.extensions; v.buffer = 0; v.byteLength = e ? e.count * e.byteStride : v.byteLength; v.byteOffset = at;
    out.push(b); at += b.length;
  }
  J.buffers = [{ byteLength: at }]; delete J.extensionsUsed; delete J.extensionsRequired;
  const j = pad(Buffer.from(JSON.stringify(J)), 32), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + at, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16);
  h2.writeUInt32LE(at, 0); h2.write('BIN\0', 4);
  fs.writeFileSync(path.join(to, file), Buffer.concat([h, j, h2, ...out]));
}
