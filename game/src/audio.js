// Synthesised sound for Coral Reef Grand Prix: engine, tyres, beeps and a
// whisper of crowd, all made with oscillators and noise — no audio files,
// so the game stays fully offline. Sound starts on the first user gesture,
// as browsers require; until then every call here is a quiet no-op.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    // Engine: a sawtooth through a low-pass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 2;
    this.engineOsc.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    // Tyre noise: looped white noise, gain follows sliding.
    const len = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass'; skidFilter.frequency.value = 1400; skidFilter.Q.value = 0.8;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    noise.connect(skidFilter); skidFilter.connect(this.skidGain); this.skidGain.connect(ctx.destination);
    noise.start();
  }

  setEngine(speedRatio, sliding) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05, t, 0.08);
    this.skidGain.gain.setTargetAtTime(sliding ? 0.05 : 0.0, t, 0.05);
  }

  beep(final) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = final ? 880 : 440;
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (final ? 0.5 : 0.18));
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + (final ? 0.55 : 0.2));
  }

  thud() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.2);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.engineGain) this.engineGain.gain.value = this.muted ? 0 : 0.03;
    if (this.ctx && this.skidGain && this.muted) this.skidGain.gain.value = 0;
    return this.muted;
  }
}
