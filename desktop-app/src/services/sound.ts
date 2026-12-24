import type { SoundPreset } from '../types';
import { isTauriRuntime, safeInvoke } from './tauri-bridge';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export async function playNotificationSound(
  preset: SoundPreset,
  customDataUrl?: string,
): Promise<void> {
  if (preset === 'none') return;

  if (customDataUrl) {
    try {
      const audio = new Audio(customDataUrl);
      audio.volume = 0.65;
      await audio.play();
      return;
    } catch {
      // Fall through to synthesized chime.
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq: number, start: number, duration: number, gainVal: number, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.03);
  };

  switch (preset) {
    case 'chime':
      tone(587.33, 0, 0.24, 0.08, 'sine');     // D5
      tone(880.0, 0.1, 0.34, 0.07, 'sine');    // A5
      break;
    case 'pulse':
      tone(440.0, 0, 0.16, 0.07, 'triangle');  // A4
      tone(554.37, 0.11, 0.26, 0.06, 'triangle'); // C#5
      break;
    case 'glass':
      tone(1046.5, 0, 0.38, 0.055, 'sine');    // C6
      tone(1567.98, 0.03, 0.3, 0.025, 'sine'); // G6
      break;
  }
}

export async function speakAlert(text: string): Promise<void> {
  if (isTauriRuntime()) {
    await safeInvoke('speak_text', { text });
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore unavailable TTS engines gracefully.
    }
  }
}
