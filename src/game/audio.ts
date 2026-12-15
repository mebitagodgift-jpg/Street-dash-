// Professional procedural Web Audio API 3D racing soundtrack & SFX engine

interface ChordSection {
  bassRoot: number; // Hz (sub-octave)
  arpNotes: number[]; // Hz (chord tones)
  padNotes: number[]; // Hz (mid-range chord voices)
  leadMelody: number[]; // 16 steps (0 = rest)
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private pumpBus: GainNode | null = null;
  private musicCompressor: DynamicsCompressorNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.8;
  private lastCoinTime = 0;
  private coinStreak = 0;

  // Looping 8-bar (128-step) arcade racing music sequencer state
  private musicPlaying = false;
  private musicPaused = false;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private tempoMultiplier = 1.0;

  private readonly MUSIC_TARGET_GAIN = 0.56;

  // 8-bar progression in F minor: Fm -> Db -> Ab -> Eb -> Fm -> Db -> Bbm -> C7
  private readonly sections: ChordSection[] = [
    // Bar 1: Fm (energetic opening hook)
    {
      bassRoot: 43.65, // F1
      arpNotes: [174.61, 207.65, 261.63, 349.23], // F3 Ab3 C4 F4
      padNotes: [174.61, 261.63, 415.3],
      leadMelody: [
        523.25, 0, 523.25, 0,
        622.25, 0, 523.25, 466.16,
        415.3, 0, 466.16, 0,
        523.25, 0, 349.23, 0,
      ],
    },
    // Bar 2: Db major (soaring lift)
    {
      bassRoot: 34.65, // Db1
      arpNotes: [138.59, 174.61, 207.65, 277.18], // Db3 F3 Ab3 Db4
      padNotes: [138.59, 207.65, 349.23],
      leadMelody: [
        554.37, 0, 554.37, 0,
        622.25, 0, 698.46, 0,
        622.25, 0, 554.37, 523.25,
        415.3, 0, 0, 0,
      ],
    },
    // Bar 3: Ab major (wide highway anthem)
    {
      bassRoot: 51.91, // Ab1
      arpNotes: [207.65, 261.63, 311.13, 415.3], // Ab3 C4 Eb4 Ab4
      padNotes: [207.65, 311.13, 523.25],
      leadMelody: [
        622.25, 0, 622.25, 0,
        698.46, 0, 830.61, 0,
        783.99, 0, 698.46, 0,
        622.25, 0, 523.25, 0,
      ],
    },
    // Bar 4: Eb major (driving turnaround)
    {
      bassRoot: 38.89, // Eb1
      arpNotes: [155.56, 196.0, 233.08, 311.13], // Eb3 G3 Bb3 Eb4
      padNotes: [155.56, 233.08, 392.0],
      leadMelody: [
        466.16, 0, 523.25, 0,
        622.25, 0, 587.33, 466.16,
        392.0, 0, 466.16, 523.25,
        587.33, 0, 622.25, 0,
      ],
    },
    // Bar 5: Fm (octave-up climax)
    {
      bassRoot: 43.65, // F1
      arpNotes: [174.61, 207.65, 261.63, 349.23],
      padNotes: [174.61, 261.63, 415.3],
      leadMelody: [
        698.46, 0, 698.46, 0,
        830.61, 0, 698.46, 622.25,
        523.25, 0, 622.25, 0,
        698.46, 0, 523.25, 0,
      ],
    },
    // Bar 6: Db major (bright climb)
    {
      bassRoot: 34.65, // Db1
      arpNotes: [138.59, 174.61, 207.65, 277.18],
      padNotes: [138.59, 207.65, 349.23],
      leadMelody: [
        554.37, 0, 622.25, 0,
        698.46, 0, 830.61, 0,
        932.33, 0, 830.61, 698.46,
        622.25, 0, 554.37, 0,
      ],
    },
    // Bar 7: Bbm (intense tension)
    {
      bassRoot: 58.27, // Bb1
      arpNotes: [233.08, 277.18, 349.23, 466.16], // Bb3 Db4 F4 Bb4
      padNotes: [233.08, 349.23, 554.37],
      leadMelody: [
        698.46, 0, 622.25, 0,
        554.37, 0, 466.16, 0,
        554.37, 0, 622.25, 0,
        698.46, 0, 783.99, 0,
      ],
    },
    // Bar 8: C7sus4 -> C7 (high-energy cadence back to Bar 1)
    {
      bassRoot: 65.41, // C2
      arpNotes: [196.0, 261.63, 329.63, 392.0], // G3 C4 E4 G4
      padNotes: [196.0, 261.63, 392.0],
      leadMelody: [
        783.99, 0, 698.46, 0,
        659.25, 0, 587.33, 523.25,
        587.33, 0, 659.25, 0,
        783.99, 0, 1046.5, 0,
      ],
    },
  ];

  constructor() {
    try {
      const savedMute = localStorage.getItem('streetdash_muted');
      if (savedMute === 'true') {
        this.muted = true;
      }
      const savedVol = localStorage.getItem('streetdash_volume');
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('streetdash_muted', String(mute));
    } catch {
      // ignore
    }
    this.applyMasterGain();
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      try {
        localStorage.setItem('streetdash_muted', 'false');
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem('streetdash_volume', String(clamped));
    } catch {
      // ignore
    }
    this.applyMasterGain();
  }

  public setTempoMultiplier(mult: number): void {
    this.tempoMultiplier = Math.max(1, Math.min(1.22, mult));
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private ensureGraph(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.pumpBus = this.ctx.createGain();

        // Studio compressor for tight, loud, non-clipping arcade mix
        this.musicCompressor = this.ctx.createDynamicsCompressor();
        this.musicCompressor.threshold.value = -14;
        this.musicCompressor.knee.value = 10;
        this.musicCompressor.ratio.value = 4.5;
        this.musicCompressor.attack.value = 0.004;
        this.musicCompressor.release.value = 0.14;

        // Dotted-8th stereo-style shimmer echo send for racing synths
        const delayNode = this.ctx.createDelay(0.6);
        delayNode.delayTime.value = 0.34;
        const delayFilter = this.ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 2600;
        const delayFeedback = this.ctx.createGain();
        delayFeedback.gain.value = 0.28;
        this.delaySend = this.ctx.createGain();
        this.delaySend.gain.value = 0.28;

        this.delaySend.connect(delayNode);
        delayNode.connect(delayFilter);
        delayFilter.connect(delayFeedback);
        delayFeedback.connect(delayNode);
        delayFilter.connect(this.pumpBus);

        this.sfxGain.gain.value = 1.0;
        this.musicGain.gain.value = this.MUSIC_TARGET_GAIN;
        this.pumpBus.gain.value = 1.0;
        this.masterGain.gain.value = this.muted ? 0 : this.volume;

        this.pumpBus.connect(this.musicCompressor);
        this.musicCompressor.connect(this.musicGain);
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Pre-bake reusable white noise buffer for snare, hats, claps, crashes
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = Math.random() * 2 - 1;
        }
      } catch {
        this.ctx = null;
        return false;
      }
    }
    return true;
  }

  public unlock(): void {
    if (!this.ensureGraph() || !this.ctx) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Play a tiny silent buffer to reliably unlock audio on Android WebViews & Chrome
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore if already unlocked
    }
    this.applyMasterGain();
  }

  // --- Looping 8-Bar 3D Racing Music Sequencer ---

  public startMusic(): void {
    this.unlock();
    if (!this.ctx || !this.musicGain) return;

    this.musicPlaying = true;
    this.musicPaused = false;
    this.currentStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.05;

    try {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(this.MUSIC_TARGET_GAIN, this.ctx.currentTime, 0.03);
    } catch {
      this.musicGain.gain.value = this.MUSIC_TARGET_GAIN;
    }

    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 35);
    }

    if (this.ctx.state === 'running') {
      this.scheduleSteps();
    } else {
      this.ctx
        .resume()
        .then(() => {
          if (this.musicPlaying && !this.musicPaused && this.ctx) {
            this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.03);
            this.scheduleSteps();
          }
        })
        .catch(() => {});
    }
  }

  public pauseMusic(): void {
    this.musicPaused = true;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx && this.musicGain) {
      try {
        this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      } catch {
        this.musicGain.gain.value = 0;
      }
    }
  }

  public resumeMusic(): void {
    if (!this.musicPlaying) return;
    this.unlock();
    if (!this.ctx || !this.musicGain) return;

    this.musicPaused = false;
    this.nextStepTime = this.ctx.currentTime + 0.04;

    try {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(this.MUSIC_TARGET_GAIN, this.ctx.currentTime, 0.04);
    } catch {
      this.musicGain.gain.value = this.MUSIC_TARGET_GAIN;
    }

    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 35);
    }
    this.scheduleSteps();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.musicPaused = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx && this.musicGain) {
      try {
        this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
      } catch {
        this.musicGain.gain.value = 0;
      }
    }
  }

  private scheduleSteps(): void {
    if (!this.musicPlaying || this.musicPaused || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;

    const lookahead = 0.12;
    const baseBpm = 136 * this.tempoMultiplier;
    const stepDuration = 60 / baseBpm / 4; // 16th note

    // Prevent catch-up burst if tab was suspended
    if (this.nextStepTime < this.ctx.currentTime - 0.2) {
      this.nextStepTime = this.ctx.currentTime + 0.03;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      if (!this.muted && this.volume > 0) {
        this.triggerRacingStep(this.currentStep, this.nextStepTime, stepDuration);
      }
      this.nextStepTime += stepDuration;
      this.currentStep = (this.currentStep + 1) % 128;
    }
  }

  private triggerRacingStep(globalStep: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicCompressor || !this.pumpBus || !this.delaySend) return;

    const bar = Math.floor(globalStep / 16);
    const step = globalStep % 16;
    const section = this.sections[bar];
    const intensity = (this.tempoMultiplier - 1) / 0.22; // 0.0 -> 1.0 as runner speeds up

    // 1. 4-on-the-floor Racing Kick + Sidechain Pump on PumpBus
    if (step % 4 === 0) {
      // Sub body
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(155, time);
      kick.frequency.exponentialRampToValueAtTime(44, time + 0.095);

      kGain.gain.setValueAtTime(0.62, time);
      kGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

      kick.connect(kGain);
      kGain.connect(this.musicCompressor);
      kick.start(time);
      kick.stop(time + 0.17);

      // Punchy transient click
      const click = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1100, time);
      click.frequency.exponentialRampToValueAtTime(180, time + 0.018);
      cGain.gain.setValueAtTime(0.24, time);
      cGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);
      click.connect(cGain);
      cGain.connect(this.musicCompressor);
      click.start(time);
      click.stop(time + 0.025);

      // Sidechain pump on synth/arp/pad bus for pro EDM racing energy
      this.pumpBus.gain.cancelScheduledValues(time);
      this.pumpBus.gain.setValueAtTime(0.42, time);
      this.pumpBus.gain.linearRampToValueAtTime(1.0, time + stepDur * 2.2);
    }

    // 2. Snare + Clap Backbeat on beats 2 & 4 (plus bar-8 fill)
    const isBackbeat = step === 4 || step === 12;
    const isTurnaroundFill = bar === 7 && (step === 11 || step === 13 || step === 14 || step === 15);
    if ((isBackbeat || isTurnaroundFill) && this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isTurnaroundFill ? 2400 : 1950, time);
      bp.Q.value = 0.85;

      const nGain = this.ctx.createGain();
      const level = isBackbeat ? 0.34 : 0.16 + (step - 11) * 0.04;
      nGain.gain.setValueAtTime(level, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + (isBackbeat ? 0.15 : 0.08));

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.musicCompressor);
      noise.start(time);
      noise.stop(time + 0.16);

      if (isBackbeat) {
        const body = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(210, time);
        body.frequency.exponentialRampToValueAtTime(105, time + 0.07);
        bGain.gain.setValueAtTime(0.24, time);
        bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
        body.connect(bGain);
        bGain.connect(this.musicCompressor);
        body.start(time);
        body.stop(time + 0.09);
      }
    }

    // 3. Driving 16th-note Hi-Hats (open hat on off-beats)
    if (this.noiseBuffer && (step % 2 === 1 || step % 4 === 2 || intensity > 0.25)) {
      const isOpen = step % 4 === 2;
      const hat = this.ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(isOpen ? 6800 : 8800, time);

      const hGain = this.ctx.createGain();
      const hatLevel = isOpen ? 0.14 : step % 2 === 1 ? 0.08 : 0.045;
      hGain.gain.setValueAtTime(hatLevel, time);
      hGain.gain.exponentialRampToValueAtTime(0.001, time + (isOpen ? 0.1 : 0.038));

      hat.connect(hp);
      hp.connect(hGain);
      hGain.connect(this.musicCompressor);
      hat.start(time);
      hat.stop(time + (isOpen ? 0.11 : 0.045));
    }

    // 4. Crash Cymbal Accent at Bar 1 & Bar 5 downbeats
    if (step === 0 && (bar === 0 || bar === 4) && this.noiseBuffer) {
      const crash = this.ctx.createBufferSource();
      crash.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, time);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.22, time);
      cGain.gain.exponentialRampToValueAtTime(0.001, time + 0.48);

      crash.connect(hp);
      hp.connect(cGain);
      cGain.connect(this.pumpBus);
      crash.start(time);
      crash.stop(time + 0.49);
    }

    // 5. Rolling 16th-Note Synthwave Octave Bassline (tracks chord root)
    // Skip exact downbeat (step 0,4,8,12) sub-clutter slightly or play tight 16ths for classic racing drive
    const bassFreq = step % 4 === 2 ? section.bassRoot * 2 : section.bassRoot;
    const bassSaw = this.ctx.createOscillator();
    const bassSub = this.ctx.createOscillator();
    const bassFilter = this.ctx.createBiquadFilter();
    const bassGain = this.ctx.createGain();

    bassSaw.type = 'sawtooth';
    bassSaw.frequency.setValueAtTime(bassFreq * 2, time); // bright upper bass harmonic
    bassSub.type = 'triangle';
    bassSub.frequency.setValueAtTime(bassFreq, time); // deep sub foundation

    const cutoffPeak = 920 + intensity * 480 + (step % 4 === 2 ? 260 : 0);
    bassFilter.type = 'lowpass';
    bassFilter.Q.value = 3.2;
    bassFilter.frequency.setValueAtTime(cutoffPeak, time);
    bassFilter.frequency.exponentialRampToValueAtTime(210, time + stepDur * 0.92);

    const bassLevel = step % 4 === 0 ? 0.14 : 0.25; // natural ducking under kick
    bassGain.gain.setValueAtTime(bassLevel, time);
    bassGain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.95);

    bassSaw.connect(bassFilter);
    bassSub.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(this.musicCompressor);

    bassSaw.start(time);
    bassSub.start(time);
    bassSaw.stop(time + stepDur);
    bassSub.stop(time + stepDur);

    // 6. Lush Sidechained Power-Chord Pad on Beat 1 & Beat 3 of each bar
    if (step === 0 || step === 8) {
      const padDur = stepDur * 8;
      section.padNotes.forEach((freq) => {
        if (!this.ctx || !this.pumpBus) return;
        const padOsc = this.ctx.createOscillator();
        const padFilter = this.ctx.createBiquadFilter();
        const padGain = this.ctx.createGain();

        padOsc.type = 'sawtooth';
        padOsc.frequency.setValueAtTime(freq, time);
        padOsc.detune.setValueAtTime((Math.random() - 0.5) * 10, time);

        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(1100 + intensity * 500, time);

        padGain.gain.setValueAtTime(0.001, time);
        padGain.gain.linearRampToValueAtTime(0.048, time + 0.05);
        padGain.gain.exponentialRampToValueAtTime(0.002, time + padDur);

        padOsc.connect(padFilter);
        padFilter.connect(padGain);
        padGain.connect(this.pumpBus);
        padOsc.start(time);
        padOsc.stop(time + padDur + 0.02);
      });
    }

    // 7. Sparkling 16th-Note Arcade Arpeggiator
    const arpFreq = section.arpNotes[step % section.arpNotes.length];
    if (arpFreq) {
      const arp = this.ctx.createOscillator();
      const arpFilter = this.ctx.createBiquadFilter();
      const arpGain = this.ctx.createGain();

      arp.type = 'square';
      arp.frequency.setValueAtTime(arpFreq * (step % 8 >= 4 ? 2 : 1), time);

      arpFilter.type = 'lowpass';
      arpFilter.frequency.setValueAtTime(1850 + intensity * 650, time);
      arpFilter.frequency.exponentialRampToValueAtTime(520, time + stepDur * 0.85);

      arpGain.gain.setValueAtTime(0.055, time);
      arpGain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.85);

      arp.connect(arpFilter);
      arpFilter.connect(arpGain);
      arpGain.connect(this.pumpBus);
      arpGain.connect(this.delaySend);

      arp.start(time);
      arp.stop(time + stepDur * 0.9);
    }

    // 8. Heroic Dual-Detuned SuperSaw Racing Lead Melody
    const leadFreq = section.leadMelody[step];
    if (leadFreq > 0) {
      // Calculate sustain length based on consecutive rests following this note
      let sustainSteps = 1;
      for (let look = step + 1; look < 16; look++) {
        if (section.leadMelody[look] === 0 && sustainSteps < 3) {
          sustainSteps++;
        } else {
          break;
        }
      }
      const noteDur = stepDur * sustainSteps * 0.92;

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const leadFilter = this.ctx.createBiquadFilter();
      const leadGain = this.ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(leadFreq, time);
      oscB.frequency.setValueAtTime(leadFreq, time);
      oscA.detune.setValueAtTime(-8, time);
      oscB.detune.setValueAtTime(8, time);

      leadFilter.type = 'lowpass';
      leadFilter.Q.value = 2.0;
      leadFilter.frequency.setValueAtTime(3400 + intensity * 900, time);
      leadFilter.frequency.exponentialRampToValueAtTime(1200, time + noteDur);

      leadGain.gain.setValueAtTime(0.001, time);
      leadGain.gain.linearRampToValueAtTime(0.11, time + 0.012);
      leadGain.gain.exponentialRampToValueAtTime(0.001, time + noteDur);

      oscA.connect(leadFilter);
      oscB.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(this.pumpBus);
      leadGain.connect(this.delaySend);

      oscA.start(time);
      oscB.start(time);
      oscA.stop(time + noteDur + 0.02);
      oscB.stop(time + noteDur + 0.02);
    }
  }

  // --- Gameplay Sound Effects ---

  public playCoin(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    if (now - this.lastCoinTime < 0.45) {
      this.coinStreak = Math.min(this.coinStreak + 1, 10);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTime = now;

    const baseFreq = 920 * Math.pow(1.045, this.coinStreak);
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.08);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(baseFreq * 2, now);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 2.5, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.18);
    osc2.stop(now + 0.18);
  }

  public playJump(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.17, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playSlide(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playLaneSwitch(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playCrash(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.36);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.39);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.25);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.26, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      noise.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.27);
    }
  }

  public playStart(): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ensureGraph() || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }
}

export const soundEngine = new SoundEngine();
