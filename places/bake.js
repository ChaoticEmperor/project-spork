// ─────────────────────────────────────────────────────────────────────────────
// bake.js — the dark of corners. The place is looked at once from straight above; from the heights in that picture follows how much of the sky every spot of
// ground still sees ("ambient occlusion" of a height field: in 8 directions, how high is the horizon?). 384 × 384 dots for 34 × 34 m, so 9 cm each.
// Worked out when the place is made and after an edit, never while playing. Leaves count apart: they darken softly what is under them.
//   red = share of the sky, green = height of the ground there, blue = height of the highest solid thing (the grass keeps out of it)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { LAND } from './shade.js';

const SIDE = 384, WIDE = 34, SOLID = 5, LEAVES = 6;
export class Corners {
  constructor(renderer, uniforms) {
    this.renderer = renderer; const rt = () => new THREE.WebGLRenderTarget(SIDE, SIDE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.top = rt(); this.out = rt(); this.out.texture.wrapS = this.out.texture.wrapT = THREE.ClampToEdgeWrapping; this.camera = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, WIDE / 2, -WIDE / 2, 1, 200); this.camera.position.set(0, 100, 0); this.camera.up.set(0, 0, -1); this.camera.lookAt(0, 0, 0); this.camera.updateMatrixWorld();
    this.high = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uWhich: { value: 0 } }, vertexShader: 'varying float y; void main() {\n#ifdef USE_INSTANCING\n vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);\n#else\n vec4 w = modelMatrix * vec4(position, 1.0);\n#endif\n y = w.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float y; uniform float uWhich; void main() { gl_FragColor = vec4(uWhich < 0.5 ? y : -99.0, uWhich < 0.5 ? -99.0 : y, -99.0, 1.0); }' });
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uTop: { value: this.top.texture }, uLand: uniforms.uLand, uFar: uniforms.uFar, uCell: uniforms.uCell, uCorner: uniforms.uCorner, uBare: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 vUv; uniform sampler2D uTop; uniform float uBare; ${LAND}
      vec4 above(vec2 p) { return texture2D(uTop, vec2(p.x, 1.0 - p.y)); }      // (seen from above, north is down)
      void main() {
        vec2 xz = (vUv - 0.5) * ${WIDE.toFixed(1)}; vec4 here = above(vUv); float g;
        if (uBare < 0.5) g = highAt(xz); else { g = here.r; for (int i = 0; i < 24; i++) { float a = float(i) * 2.4, r = 0.12 * sqrt(float(i) + 0.5) * 2.4; float h = above(vUv + r / ${WIDE.toFixed(1)} * vec2(cos(a), sin(a))).r; if (h > -50.0) g = g < -50.0 ? h : min(g, h); } }      // a place without ground: the lowest floor nearby
        float lost = 0.0, roof = 0.0; for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236 + 0.2, s = 0.0; vec2 d = vec2(cos(a), sin(a)) / ${WIDE.toFixed(1)}; for (int k = 0; k < 6; k++) { float r = 0.09 * pow(1.85, float(k)); vec4 t = above(vUv + d * r); float up = max(t.r - g, t.g - g < 1.3 ? 0.4 * (t.g - g) : 0.0); s = max(s, up / sqrt(up * up + r * r + 0.004) * smoothstep(0.0, 0.04, up) * (1.0 - float(k) * 0.08)); roof += smoothstep(0.8, 1.6, t.g - g) * (k > 1 ? 1.0 : 0.0); } lost += s * s; }
        float a = 1.0 - 0.85 * lost / 12.0; a *= 1.0 - 0.45 * roof / 48.0; gl_FragColor = vec4(clamp(a, 0.12, 1.0), g, max(here.r, -60.0), 1.0);
      }` });
    this.stage = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.mat); this.quad.frustumCulled = false; this.stage.add(this.quad); this.flat = new THREE.Camera();
  }
  get picture() { return this.out.texture; }
  /** which meshes throw darkness: call once per mesh. what: 'solid' | 'leaves' */
  static mark(mesh, what) { mesh.layers.enable(what === 'leaves' ? LEAVES : SOLID); }
  make(scene, bare, draw) {
    const R = this.renderer, old = R.getRenderTarget(), mask = this.camera.layers, clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha(), auto = R.autoClear, tone = R.toneMapping, S = scene.overrideMaterial, bg = scene.background; R.toneMapping = THREE.NoToneMapping; R.autoClear = false; scene.overrideMaterial = this.high; scene.background = null; const shadows = R.shadowMap.needsUpdate, autoS = R.shadowMap.autoUpdate; R.shadowMap.needsUpdate = false; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.top); const gl = R.getContext(); gl.colorMask(true, true, true, true); R.setClearColor(0x000000, 0); R.clear(); gl.clearBufferfv(gl.COLOR, 0, [-99, -99, -99, 1]);
    mask.set(SOLID); this.#only('r', () => draw(scene, this.camera)); R.clearDepth(); mask.set(LEAVES); this.#only('g', () => draw(scene, this.camera));
    scene.overrideMaterial = S; scene.background = bg; this.mat.uniforms.uBare.value = bare ? 1 : 0; R.setRenderTarget(this.out); draw(this.stage, this.flat);
    R.setRenderTarget(old); R.setClearColor(clear, alpha); R.autoClear = auto; R.toneMapping = tone; R.shadowMap.needsUpdate = shadows; R.shadowMap.autoUpdate = autoS;
  }
  // one half of the picture at a time: the larger height wins, the other channel stays as it is
  #only(c, f) { this.high.uniforms.uWhich.value = c === 'r' ? 0 : 1; f(); }
}
