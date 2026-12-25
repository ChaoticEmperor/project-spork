// ─────────────────────────────────────────────────────────────────────────────
// glow.js — only at "high": the picture is drawn with full brightness into memory first, so that lamps can shine over their edge (bloom).
// The bright parts are halved five times and added up again on the way back (the "dual filter" idea of Bjørge 2015, as in Call of Duty 2014), which costs little more than one full picture.
// The last step does what the materials do by themselves at "phone": film-like brightness (ACES), then darker corners of the picture and a trace of grain.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
const STEPS = 5, VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Glow {
  constructor(renderer) {
    this.renderer = renderer; this.size = new THREE.Vector2(); this.full = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.small = Array.from({ length: STEPS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const mat = (f, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.down = mat('varying vec2 vUv; uniform sampler2D from; uniform vec2 px; uniform float first; vec3 at(vec2 o) { return min(texture2D(from, vUv + o * px).rgb, 40.0); } void main() { vec3 c = at(vec2(0)) * 4.0 + at(vec2(1, 1)) + at(vec2(-1, 1)) + at(vec2(1, -1)) + at(vec2(-1, -1)); c /= 8.0; if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.9, 2.4, l); } gl_FragColor = vec4(c, 1.0); }', { from: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mat('varying vec2 vUv; uniform sampler2D from; uniform vec2 px; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = i == 0 ? vec2(1, 1) : i == 1 ? vec2(-1, 1) : i == 2 ? vec2(1, -1) : vec2(-1, -1); c += texture2D(from, vUv + d * px).rgb * 2.0 + texture2D(from, vUv + 2.0 * px * (i < 2 ? vec2(d.x, 0.0) : vec2(0.0, d.x))).rgb; } gl_FragColor = vec4(c / 12.0, 1.0); }', { from: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.last = mat('varying vec2 vUv; uniform sampler2D from, glow; uniform float much, uTime; void main() { vec3 c = texture2D(from, vUv).rgb + texture2D(glow, vUv).rgb * much; vec2 q = vUv - 0.5; c *= 1.0 - 0.42 * smoothstep(0.12, 0.62, dot(q, q)); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012; }', { from: { value: null }, glow: { value: null }, much: { value: 0.12 }, uTime: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.quad.frustumCulled = false; this.stage = new THREE.Scene(); this.stage.add(this.quad); this.camera = new THREE.Camera();
  }
  render(draw, scene, camera, time) {
    const R = this.renderer, s = R.getDrawingBufferSize(this.size), auto = R.info.autoReset; if (this.full.width !== s.x || this.full.height !== s.y) { this.full.setSize(s.x, s.y); this.small.forEach((t, i) => t.setSize(Math.max(2, s.x >> i + 1), Math.max(2, s.y >> i + 1))); }
    R.setRenderTarget(this.full); draw(scene, camera); const shadows = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; R.info.autoReset = false;
    const pass = (mat, from, to, clear = true) => { mat.uniforms.from.value = from.texture; mat.uniforms.px?.value.set(1 / from.width, 1 / from.height); this.quad.material = mat; R.setRenderTarget(to); const a = R.autoClear; R.autoClear = clear; draw(this.stage, this.camera); R.autoClear = a; };
    this.small.forEach((t, i) => { this.down.uniforms.first.value = i ? 0 : 1; pass(this.down, i ? this.small[i - 1] : this.full, t); }); for (let i = STEPS - 1; i > 0; i--) pass(this.up, this.small[i], this.small[i - 1], false);
    this.last.uniforms.glow.value = this.small[0].texture; this.last.uniforms.uTime.value = time; pass(this.last, this.full, null); R.info.autoReset = auto; R.shadowMap.needsUpdate = shadows;
  }
  free() { this.full.dispose(); this.small.forEach((t) => t.dispose()); for (const m of [this.down, this.up, this.last]) m.dispose(); this.quad.geometry.dispose(); }
}
