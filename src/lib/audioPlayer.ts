import type { DetectedLanguage } from '../shared/actions';

let currentAudio: HTMLAudioElement | null = null;
let activeCancelToken = 0;

export function playWakeChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14); // A5
    osc2.frequency.setValueAtTime(1174.66, now + 0.06);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.06);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);

    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 450);
  } catch {
    // Non-blocking chime
  }
}

export function stopAssistantAudio(): void {
  activeCancelToken += 1;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserSynthesis(
  text: string,
  language: DetectedLanguage,
  token: number
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    if (token !== activeCancelToken) {
      resolve();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const targetLang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = 1.03;
    utterance.pitch = 1.05;

    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(language === 'hi' ? 'hi' : 'en')) ||
      voices[0];

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

export async function speakAssistantText(
  text: string,
  voice: string,
  language: DetectedLanguage
): Promise<void> {
  stopAssistantAudio();
  const token = activeCancelToken;

  if (!text.trim()) return;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        voice,
        language: language === 'hi' ? 'hi' : 'en',
      }),
    });

    if (token !== activeCancelToken) return;

    if (res.ok) {
      const payload = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (payload.audioBase64) {
        const mime = payload.mimeType || 'audio/wav';
        const audio = new Audio(`data:${mime};base64,${payload.audioBase64}`);
        currentAudio = audio;
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => {
            // Autoplay fallback to speech synthesis if needed
            speakWithBrowserSynthesis(text, language, token).then(resolve);
          });
        });
        if (currentAudio === audio) {
          currentAudio = null;
        }
        return;
      }
    }
  } catch {
    // Graceful fallback to browser speech synthesis below
  }

  await speakWithBrowserSynthesis(text, language, token);
}
