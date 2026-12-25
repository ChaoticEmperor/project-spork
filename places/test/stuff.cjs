// stuff.cjs — a sheet of all materials as flat pictures, to look at them. NODE_PATH=$(npm root -g) node places/test/stuff.cjs <file.png> [relief]
const open = require('./open.cjs'), fs = require('fs');
(async () => {
  const g = await open({ w: 360, h: 300 }), t0 = Date.now();
  const url = await g.js(async (relief) => {
    const { stuff, LAYERS } = await import('/places/stuff.js'), T = await import('three'), R = places.view.renderer, S = stuff(R, 384), W = 1536, H = 1024, rt = new T.WebGLRenderTarget(W, H), s = new T.Scene(), m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { a: { value: relief ? S.relief : S.colour } }, vertexShader: 'out vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp sampler2DArray; in vec2 u; out vec4 o; uniform sampler2DArray a; void main(){ vec2 p=u*vec2(6.,4.); float l=floor(p.x)+6.*(3.-floor(p.y)); vec4 c=texture(a,vec3(fract(p)*1.5,l)); o=vec4(${relief ? 'c.rgb' : 'pow(c.rgb/.4*.35,vec3(.4545))'},1.); }` })); s.add(m);
    R.setRenderTarget(rt); R.render(s, new T.Camera()); const px = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, px); R.setRenderTarget(null); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), d = x.createImageData(W, H); for (let y = 0; y < H; y++) d.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(d, 0, 0); return c.toDataURL('image/png');
  }, process.argv[3] === 'relief'); fs.writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64')); console.log(Date.now() - t0, 'ms', g.log.join('\n').slice(0, 3000)); await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
