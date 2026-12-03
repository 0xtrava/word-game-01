// WORDLOOM sounds: tiny WebAudio synth blips, no audio files. Everything is
// guarded so a missing or suspended AudioContext can never break the game.
let context = null;

function getContext() {
  if (context) return context;
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
    return context;
  } catch {
    return null;
  }
}

function blip(frequency, duration, type, volume, when = 0) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(ctx.currentTime + when);
    oscillator.stop(ctx.currentTime + when + duration);
  } catch {
    // Sound is decoration; never let it break play.
  }
}

export function playSound(kind) {
  if (kind === 'select') blip(620, 0.06, 'sine', 0.08);
  else if (kind === 'valid') {
    blip(523, 0.09, 'sine', 0.1);
    blip(784, 0.12, 'sine', 0.1, 0.08);
  } else if (kind === 'invalid') blip(160, 0.18, 'sawtooth', 0.06);
  else if (kind === 'weave') {
    blip(523, 0.1, 'triangle', 0.12);
    blip(659, 0.1, 'triangle', 0.12, 0.07);
    blip(784, 0.16, 'triangle', 0.12, 0.14);
  } else if (kind === 'round') {
    blip(392, 0.12, 'sine', 0.1);
    blip(523, 0.18, 'sine', 0.1, 0.1);
  }
}
