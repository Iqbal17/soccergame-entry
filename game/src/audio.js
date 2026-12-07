// Sunset Strikers — synthesized sound, no audio files.
// Every sound is built with the Web Audio API: oscillators and filtered
// noise, so the game makes no network requests. The AudioContext is created
// lazily on the first user gesture and every call is guarded, so the game
// stays silent (never crashing) when audio is unavailable.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    // No AudioContext may exist before a real user gesture: creating one
    // during page load or scene setup trips the browser's autoplay
    // warning. Listeners registered here arm ensure(); Input's own
    // gesture callback (main.js) calls ensure() only after a gesture
    // has already fired, so the flag is set by then.
    this.gestureSeen = false;
    if (typeof window !== 'undefined') {
      const onGesture = () => { this.gestureSeen = true; };
      window.addEventListener('keydown', onGesture, { once: true });
      window.addEventListener('pointerdown', onGesture, { once: true });
    }
  }

  // Create the context on first gesture. Safe to call repeatedly, and a
  // no-op until a real gesture has happened.
  ensure() {
    if (!this.gestureSeen) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      // One second of white noise, reused by the crowd swell.
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (err) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // A short tone with a pitch slide and a fast decay.
  tone(freqFrom, freqTo, duration, type, volume, when = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + duration);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch (err) {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  // Kick thump: a low sine dropping fast, louder with shot power.
  kick(power = 0.5) {
    this.tone(150, 42, 0.14, 'sine', 0.25 + 0.55 * power);
    this.tone(90, 55, 0.08, 'triangle', 0.2);
  }

  // Whistle: two-tone, with an optional second blast. A long blast reads
  // as full time, short blasts as kickoff / goal.
  whistle(blasts = 1) {
    for (let b = 0; b < blasts; b++) {
      const when = b * 0.45;
      this.tone(2350, 2350, 0.32, 'square', 0.1, when);
      this.tone(2470, 2470, 0.32, 'square', 0.08, when);
    }
  }

  // Crowd swell on a goal: band-passed noise rising then fading over ~2s.
  crowd() {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 2.2);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + 2.3);
    } catch (err) {
      // See tone(): sound must never break the game.
    }
  }

  // Menu click / UI blip.
  click() {
    this.tone(880, 660, 0.07, 'sine', 0.18);
  }
}
