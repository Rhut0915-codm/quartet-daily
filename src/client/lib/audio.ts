const MUTE_KEY = 'quartet:muted';

let audioCtx: AudioContext | null = null;
let mutedState = false;

try {
  mutedState = window.localStorage.getItem(MUTE_KEY) === '1';
} catch {
  mutedState = false;
}

function getAudioContext(): AudioContext | null {
  if (mutedState) return null;
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  return mutedState;
}

export function toggleSoundMuted(): boolean {
  mutedState = !mutedState;
  try {
    window.localStorage.setItem(MUTE_KEY, mutedState ? '1' : '0');
  } catch {
    // Ignore storage restriction
  }
  if (!mutedState) {
    playTap();
  }
  return mutedState;
}

function playTone(
  freq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec: number = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      now + durationSec
    );
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playTap(): void {
  playTone(540, 290, 0.045, 'triangle', 0.07);
}

export function playWoodClack(): void {
  playTone(230, 110, 0.075, 'triangle', 0.14);
  playTone(620, 440, 0.03, 'sine', 0.05);
}

export function playRotate(): void {
  playTone(420, 580, 0.055, 'sine', 0.075);
}

export function playBlocked(): void {
  playTone(145, 95, 0.1, 'sawtooth', 0.05);
}

export function playBumperPing(): void {
  playTone(740, 520, 0.09, 'sine', 0.11);
  playTone(1110, 880, 0.07, 'triangle', 0.05);
}

export function playTokenChime(index: number): void {
  const notes = [659.25, 783.99, 987.77];
  const f = notes[index % notes.length] ?? 783.99;
  playTone(f, f * 1.01, 0.16, 'sine', 0.11);
}

export function playBellWin(): void {
  playTone(880, 880, 0.45, 'sine', 0.14, 0);
  playTone(1318.5, 1318.5, 0.35, 'triangle', 0.07, 0.01);
  playTone(1760, 1760, 0.3, 'sine', 0.05, 0.02);
}

export function playScaleSettle(isExact: boolean): void {
  if (isExact) {
    playTone(523.25, 523.25, 0.32, 'sine', 0.12, 0);
    playTone(783.99, 783.99, 0.36, 'sine', 0.1, 0.06);
  } else {
    playTone(310, 260, 0.09, 'triangle', 0.08, 0);
  }
}

export function playVictory(): void {
  const chord = [523.25, 659.25, 783.99, 987.77];
  chord.forEach((freq, idx) => {
    playTone(freq, freq, 0.28, 'sine', 0.1, idx * 0.065);
  });
}
