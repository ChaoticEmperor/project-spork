// sound.js — a few synthesised thumps and clicks (no audio files).
export class Sound {
  constructor() { this.muted = false; this.ctx = null; }
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => 0); return; }
    try {
      const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = C.createGain(); this.out.gain.value = this.muted ? 0 : 0.5; this.out.connect(C.destination);
      const b = this.noise = C.createBuffer(1, C.sampleRate * 0.4, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { this.ctx = null; }
  }
  mute(m) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : 0.5; }
  #burst(freq, len, gain, q = 0.8, type = 'lowpass') {
    const C = this.ctx; if (!C || C.state !== 'running') return;
    const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t = C.currentTime; s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.1); s.stop(t + len);
  }
  #tone(f0, f1, len, gain, type = 'sine') {
    const C = this.ctx; if (!C || C.state !== 'running') return;
    const o = C.createOscillator(), g = C.createGain(), t = C.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len);
  }
  step(v, k = 1) { this.#burst(380 + v * 90, 0.07, (0.12 + v * 0.05) * k); this.#tone(95, 55, 0.07, (0.10 + v * 0.03) * k); }
  clap() { this.#burst(1500, 0.06, 0.4, 0.9, 'bandpass'); }
  whoosh() { this.#burst(700, 0.16, 0.22, 0.5, 'bandpass'); }
  thud(k) { this.#burst(260, 0.18, 0.5 * k + 0.1); this.#tone(80, 38, 0.2, 0.5 * k + 0.1); }
  shot() { this.#burst(2600, 0.10, 0.55, 0.6); this.#tone(210, 60, 0.12, 0.4, 'triangle'); }
  ding() { this.#tone(1250, 1240, 0.35, 0.16); this.#tone(1880, 1870, 0.25, 0.08); }
}
