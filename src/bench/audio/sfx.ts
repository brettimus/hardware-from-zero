/** Sound effects made with Web Audio. No audio files. Every method is safe to call when Web Audio is missing or still locked. */
export interface Sfx {
  /** Create or resume the audio context. Call it inside a user gesture. */
  unlock(): void;
  setMuted(muted: boolean): void;
  /** Continuous sizzle, 0..1. Drive it from the burn rate of the flux. 0 stops it. */
  sizzle(level: number): void;
  contact(): void;
  flow(): void;
  /** Solder freezes. */
  tink(): void;
  snip(): void;
  /** Tip on brass wool. */
  scrape(): void;
  /** Continuity tone of the meter. */
  beep(on: boolean): void;
  click(): void;
  power(on: boolean): void;
  /** A part fails. */
  pop(): void;
  dispose(): void;
}

type Ctor = new () => AudioContext;

export function createSfx(): Sfx {
  let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
  let muted = false, dead = false, level = 0, beeping = false;
  let siz: { gain: GainNode; stop(): void } | null = null, tone: { gain: GainNode; osc: OscillatorNode } | null = null;
  let crackle: ReturnType<typeof setTimeout> | undefined;

  /** Run a sound only when the context is running. */
  const play = (fn: (c: AudioContext, o: GainNode, t: number) => void) => {
    if (!ctx || !out || dead || muted || ctx.state !== 'running') return;
    try { fn(ctx, out, ctx.currentTime); } catch { /* A sound must never stop the game. */ }
  };
  const env = (c: AudioContext, o: AudioNode, t: number, peak: number, attack: number, decay: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(o); return g;
  };
  const burst = (type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, delay = 0, to = freq) => play((c, o, t0) => {
    const t = t0 + delay, s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    s.connect(f).connect(env(c, o, t, peak, attack, decay));
    s.start(t, Math.random() * 1.2); s.stop(t + attack + decay + 0.03);
  });
  const ping = (type: OscillatorType, f0: number, f1: number, peak: number, attack: number, decay: number, delay = 0) => play((c, o, t0) => {
    const t = t0 + delay, s = c.createOscillator();
    s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
    s.connect(env(c, o, t, peak, attack, decay)); s.start(t); s.stop(t + attack + decay + 0.03);
  });

  const stopSizzle = () => { clearTimeout(crackle); crackle = undefined; siz?.stop(); siz = null; };
  const runSizzle = () => {
    if (level <= 0) { stopSizzle(); return; }
    if (!siz) play((c, o, t) => {
      const s = c.createBufferSource(), band = c.createBiquadFilter(), high = c.createBiquadFilter(), gain = c.createGain();
      s.buffer = noise; s.loop = true;
      band.type = 'bandpass'; band.frequency.value = 4600; band.Q.value = 0.8;
      high.type = 'highpass'; high.frequency.value = 1800;
      gain.gain.setValueAtTime(0, t);
      s.connect(band).connect(high).connect(gain).connect(o); s.start();
      siz = { gain, stop: () => { const n = c.currentTime; gain.gain.cancelScheduledValues(n); gain.gain.setTargetAtTime(0, n, 0.05); s.stop(n + 0.35); } };
      const spit = () => {
        if (!siz || dead) return;
        // Short random gain spikes: small drops of flux that boil.
        const n = c.currentTime, k = 0.05 + 0.11 * level;
        siz.gain.gain.setTargetAtTime(k * (1 + Math.random() * 2.2 * level), n, 0.004);
        siz.gain.gain.setTargetAtTime(k, n + 0.014, 0.012);
        crackle = setTimeout(spit, 20 + Math.random() * 40 + (1 - level) * 60);
      };
      spit();
    });
    if (siz && ctx) siz.gain.gain.setTargetAtTime(0.05 + 0.11 * level, ctx.currentTime, 0.04);
  };
  const runBeep = () => {
    if (beeping && !tone) play((c, o, t) => {
      const osc = c.createOscillator(), low = c.createBiquadFilter(), gain = c.createGain();
      osc.type = 'square'; osc.frequency.value = 2050; low.type = 'lowpass'; low.frequency.value = 3200;
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.055, t + 0.006);
      osc.connect(low).connect(gain).connect(o); osc.start(); tone = { gain, osc };
    });
    else if (!beeping && tone && ctx) { const n = ctx.currentTime; tone.gain.gain.setTargetAtTime(0, n, 0.006); tone.osc.stop(n + 0.06); tone = null; }
  };

  return {
    unlock() {
      if (dead || typeof window === 'undefined') return;
      try {
        if (!ctx) {
          const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor }, C = w.AudioContext ?? w.webkitAudioContext;
          if (!C) return;
          // iOS: play also when the silent switch is on.
          const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
          if (session) session.type = 'playback';
          ctx = new C();
          out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8;
          const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10;
          out.connect(limit).connect(ctx.destination);
          noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state !== 'running') void ctx.resume().then(() => { runSizzle(); runBeep(); }, () => {});
      } catch { ctx = null; out = null; }
    },
    setMuted(m) {
      muted = m;
      if (ctx && out) out.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.015);
      if (!m) { runSizzle(); runBeep(); }
    },
    sizzle(l) { const n = Number.isFinite(l) ? Math.max(0, Math.min(1, l)) : 0; if (Math.abs(n - level) < 0.01 && (n > 0) === (level > 0)) return; level = n; runSizzle(); },
    contact() { burst('highpass', 2600, 0.7, 0.16, 0.001, 0.028); ping('triangle', 1500, 900, 0.07, 0.001, 0.04); },
    flow() { ping('sine', 330, 620, 0.09, 0.03, 0.2); burst('bandpass', 1400, 1.2, 0.07, 0.03, 0.2, 0, 2600); },
    tink() { ping('sine', 3300, 3260, 0.055, 0.001, 0.22); ping('sine', 5210, 5180, 0.025, 0.001, 0.12); },
    snip() { burst('highpass', 3200, 0.8, 0.3, 0.001, 0.02); ping('triangle', 2000, 1100, 0.16, 0.001, 0.035, 0.012); burst('bandpass', 5200, 2, 0.16, 0.001, 0.03, 0.03); },
    scrape() { for (let i = 0; i < 3; i++) burst('bandpass', 3000 + i * 500, 0.9, 0.16, 0.03, 0.09, i * 0.12, 5200 - i * 400); },
    beep(on) { if (on === beeping) return; beeping = on; runBeep(); },
    click() { burst('highpass', 1800, 0.7, 0.13, 0.001, 0.014); ping('triangle', 1250, 800, 0.05, 0.001, 0.02); },
    power(on) {
      burst('lowpass', 900, 0.8, 0.3, 0.001, 0.05); ping('sine', on ? 180 : 320, on ? 420 : 130, 0.11, 0.02, on ? 0.32 : 0.26, 0.03);
      if (on) ping('sine', 840, 850, 0.05, 0.02, 0.2, 0.2);
    },
    pop() { burst('lowpass', 2400, 0.6, 0.55, 0.001, 0.14, 0, 260); ping('sine', 170, 50, 0.4, 0.002, 0.18); burst('bandpass', 4200, 0.8, 0.07, 0.05, 0.5, 0.08); },
    dispose() {
      dead = true; stopSizzle();
      try { tone?.osc.stop(); void ctx?.close().catch(() => {}); } catch { /* Already closed. */ }
      tone = null; ctx = null; out = null; noise = null;
    },
  };
}
