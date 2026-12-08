import type { RunEvent } from '@/lib/runEvents';

const MASTER_VOLUME = 0.15;

// Ai generated sounds
const TROLL_NOTES = [196, 185, 175, 165];
const TROLL_NOTE_SEC = 0.18;
const WIN_NOTES = [523, 659, 784, 1047];
const WIN_NOTE_SEC = 0.08;


let ctx: AudioContext | null = null;

function getContext(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// ==== Synths ====
function tone(
  ac: AudioContext,
  type: OscillatorType,
  freq: number,
  start: number,
  sec: number,
  volume: number
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(volume * MASTER_VOLUME, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + sec);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + sec);
  return osc;
}

function playTroll(ac: AudioContext) {
  const t = ac.currentTime;
  TROLL_NOTES.forEach((freq, i) => {
    const last = i === TROLL_NOTES.length - 1;
    const sec = last ? TROLL_NOTE_SEC * 3 : TROLL_NOTE_SEC;
    const osc = tone(ac, 'sawtooth', freq, t + i * TROLL_NOTE_SEC, sec, 0.5);
    if (last) {
      const lfo = ac.createOscillator();
      const depth = ac.createGain();
      lfo.frequency.value = 6;
      depth.gain.value = 6;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t + i * TROLL_NOTE_SEC);
      lfo.stop(t + i * TROLL_NOTE_SEC + sec);
    }
  });
}

function playDeath(ac: AudioContext) {
  const t = ac.currentTime;
  const osc = tone(ac, 'square', 220, t, 0.35, 0.6);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.35);
}

function playWin(ac: AudioContext) {
  const t = ac.currentTime;
  WIN_NOTES.forEach((freq, i) => tone(ac, 'square', freq, t + i * WIN_NOTE_SEC, 0.25, 0.35));
}

const PLAY: Record<RunEvent, (ac: AudioContext) => void> = {
  trap: playTroll,
  death: playDeath,
  win: playWin,
};

export function playEventSound(event: RunEvent) {
  PLAY[event](getContext());
}
