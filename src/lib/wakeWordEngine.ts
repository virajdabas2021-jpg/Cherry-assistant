import { WAKE_PHRASES_HINT, type LanguageMode } from '../shared/actions';

export type MicStatus =
  | 'initializing'
  | 'wake-armed'
  | 'capturing-command'
  | 'paused-speaking'
  | 'muted'
  | 'permission-needed'
  | 'permission-denied'
  | 'unsupported';

export interface WakeEngineCallbacks {
  onStatusChange: (status: MicStatus) => void;
  onAudioLevel: (level: number) => void;
  onInterimText: (text: string) => void;
  onWakeDetected: () => void;
  onCommandCaptured: (transcript: string) => void;
  onErrorMessage: (message: string | null) => void;
}

interface SpeechRecognitionResultAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message?: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function matchWakePhrase(rawText: string): { matched: boolean; remainder: string } {
  const normalized = rawText
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const phrase of WAKE_PHRASES_HINT) {
    const idx = normalized.indexOf(phrase);
    if (idx !== -1) {
      const remainder = normalized.slice(idx + phrase.length).trim();
      return { matched: true, remainder };
    }
  }

  // Soft phonetic catch for "hey cherry" variants in Indian/US English accents
  const softRegex = /\b(?:hey|hay|he|hi|hello)\s+(?:cherry|cheri|cherie|chari|sherry|jerry|ceri|teri)\b/i;
  const match = normalized.match(softRegex);
  if (match && match.index !== undefined) {
    const remainder = normalized.slice(match.index + match[0].length).trim();
    return { matched: true, remainder };
  }

  // Name alone at the start, or written in Hindi script
  const nameOnly =
    normalized.match(/^(?:cherry|chery|cheri|cherie|cheery|chari|sherry)(?=\s|$)/) ??
    normalized.match(/(?:^|\s)(?:(?:हे|है|हाय|हेलो)\s*)?चेरी(?=\s|$)/);
  if (nameOnly && nameOnly.index !== undefined) {
    return { matched: true, remainder: normalized.slice(nameOnly.index + nameOnly[0].length).trim() };
  }

  return { matched: false, remainder: '' };
}

// "hey cherry hey cherry open youtube" -> "open youtube"
export function stripWakeWords(text: string): string {
  let current = text.trim();
  let check = matchWakePhrase(current);
  while (check.matched && check.remainder.length < current.length) {
    current = check.remainder;
    check = matchWakePhrase(current);
  }
  return current;
}

export class LocalWakeWordEngine {
  private callbacks: WakeEngineCallbacks;
  private recognition: BrowserSpeechRecognition | null = null;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterRaf: number | null = null;
  private restartTimer: number | null = null;
  private commandSilenceTimer: number | null = null;
  private commandMaxTimer: number | null = null;
  private singleBreathTimer: number | null = null;

  private isStarted = false;
  private isMuted = false;
  private isPausedForSpeech = false;
  private mode: 'wake' | 'command' = 'wake';
  private languageMode: LanguageMode = 'auto';
  private commandBuffer = '';
  private lastWakeAt = 0;

  constructor(callbacks: WakeEngineCallbacks) {
    this.callbacks = callbacks;
  }

  public setLanguageMode(mode: LanguageMode) {
    this.languageMode = mode;
    if (this.recognition && this.isStarted && !this.isMuted && !this.isPausedForSpeech) {
      this.recognition.lang = this.resolveRecognitionLang();
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop race
      }
    }
  }

  private resolveRecognitionLang(): string {
    if (this.languageMode === 'en') return 'en-US';
    if (this.languageMode === 'hi') return 'hi-IN';
    // en-IN excels at mixed English + Hindi/Hinglish voice capture locally
    return 'en-IN';
  }

  public async start(): Promise<void> {
    if (this.isMuted) {
      this.callbacks.onStatusChange('muted');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onStatusChange('unsupported');
      this.callbacks.onErrorMessage(
        'Local browser speech recognition is unavailable in this browser. Use Chrome/Edge or the Electron desktop build.'
      );
      return;
    }

    this.callbacks.onErrorMessage(null);
    this.callbacks.onStatusChange('initializing');

    // Start local microphone RMS meter (never sent anywhere!)
    if (!this.mediaStream && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        this.mediaStream = stream;
        this.setupAudioMeter(stream);
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name;
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          this.callbacks.onStatusChange('permission-denied');
          this.callbacks.onErrorMessage(
            'Microphone access is blocked. Allow microphone permission in your browser settings for hands-free "Hey Cherry".'
          );
          return;
        }
        this.callbacks.onStatusChange('permission-needed');
        this.callbacks.onErrorMessage(
          'Click Enable Mic once to grant browser microphone permission for local wake-word listening.'
        );
        return;
      }
    }

    this.isStarted = true;
    this.isPausedForSpeech = false;
    this.mode = 'wake';
    this.commandBuffer = '';
    this.callbacks.onStatusChange('wake-armed');
    this.spinUpRecognition();
  }

  public stopAndMute(): void {
    this.isMuted = true;
    this.isStarted = false;
    this.clearTimers();
    this.stopRecognition();
    this.teardownAudioMeter();
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.callbacks.onAudioLevel(0);
    this.callbacks.onInterimText('');
    this.callbacks.onStatusChange('muted');
  }

  public async unmuteAndStart(): Promise<void> {
    this.isMuted = false;
    await this.start();
  }

  public pauseForAssistantSpeech(): void {
    this.isPausedForSpeech = true;
    this.clearCommandTimers();
    this.callbacks.onInterimText('');
    this.stopRecognition();
    if (!this.isMuted && this.isStarted) {
      this.callbacks.onStatusChange('paused-speaking');
    }
  }

  public resumeAfterAssistantSpeech(): void {
    this.isPausedForSpeech = false;
    if (this.isMuted || !this.isStarted) return;
    this.mode = 'wake';
    this.commandBuffer = '';
    this.callbacks.onInterimText('');
    this.callbacks.onStatusChange('wake-armed');
    this.scheduleRestart(220);
  }

  public destroy(): void {
    this.isStarted = false;
    this.isMuted = true;
    this.clearTimers();
    this.stopRecognition();
    this.teardownAudioMeter();
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
  }

  /**
   * Used only by the simulated "Test Wake Phrase" button if a user has no mic
   * or wants to trigger command capture programmatically.
   */
  public triggerManualWakeWindow(): void {
    if (this.isMuted) return;
    this.enterCommandCapture('');
  }

  private setupAudioMeter(stream: MediaStream): void {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.75;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser || this.isMuted) {
          this.callbacks.onAudioLevel(0);
          return;
        }
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        const avg = sum / data.length / 255;
        this.callbacks.onAudioLevel(Math.min(1, avg * 2.4));
        this.meterRaf = requestAnimationFrame(tick);
      };
      this.meterRaf = requestAnimationFrame(tick);
    } catch {
      // Non-fatal: wake engine still works without RMS meter
    }
  }

  private teardownAudioMeter(): void {
    if (this.meterRaf !== null) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    this.analyser = null;
    if (this.audioContext) {
      this.audioContext.close().catch(() => undefined);
      this.audioContext = null;
    }
  }

  private spinUpRecognition(): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !this.isStarted || this.isMuted || this.isPausedForSpeech) return;

    this.stopRecognition();
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.lang = this.resolveRecognitionLang();

    recognition.onstart = () => {
      if (!this.isMuted && !this.isPausedForSpeech) {
        this.callbacks.onStatusChange(this.mode === 'command' ? 'capturing-command' : 'wake-armed');
      }
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (this.isMuted || this.isPausedForSpeech) return;

      let interimChunk = '';
      let finalChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += ` ${text}`;
        } else {
          interimChunk += ` ${text}`;
        }
      }

      const combined = `${finalChunk} ${interimChunk}`.trim();
      if (!combined) return;

      if (this.mode === 'wake') {
        // Check all alternatives for reliable "Hey Cherry" detection
        let matched = false;
        let remainder = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          for (let altIdx = 0; altIdx < res.length; altIdx += 1) {
            const candidate = res[altIdx]?.transcript ?? '';
            const check = matchWakePhrase(candidate);
            if (check.matched) {
              matched = true;
              remainder = check.remainder;
              break;
            }
          }
          if (matched) break;
        }
        if (!matched) {
          const combinedCheck = matchWakePhrase(combined);
          matched = combinedCheck.matched;
          remainder = combinedCheck.remainder;
        }

        if (matched && Date.now() - this.lastWakeAt > 1400) {
          this.lastWakeAt = Date.now();
          this.enterCommandCapture(remainder);
        }
      } else {
        // Command capture mode
        if (finalChunk.trim()) {
          this.commandBuffer = `${this.commandBuffer} ${finalChunk.trim()}`.trim();
        }
        const preview = stripWakeWords(`${this.commandBuffer} ${interimChunk.trim()}`);
        if (preview) {
          this.callbacks.onInterimText(preview);
          this.resetCommandSilenceTimer(preview);
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.isStarted = false;
        this.callbacks.onStatusChange('permission-denied');
        this.callbacks.onErrorMessage(
          'Microphone permission denied. Allow mic access in your browser to keep "Hey Cherry" active.'
        );
        return;
      }
      if (event.error === 'aborted' || event.error === 'no-speech') {
        return;
      }
      if (event.error === 'network') {
        this.callbacks.onErrorMessage(
          'Browser speech service hiccupped. Retrying local wake listening automatically...'
        );
      }
    };

    recognition.onend = () => {
      if (this.isStarted && !this.isMuted && !this.isPausedForSpeech) {
        this.scheduleRestart(280);
      }
    };

    this.recognition = recognition;
    try {
      recognition.start();
    } catch {
      this.scheduleRestart(600);
    }
  }

  private enterCommandCapture(initialRemainder: string): void {
    this.clearCommandTimers();
    this.mode = 'command';
    initialRemainder = stripWakeWords(initialRemainder);
    this.commandBuffer = initialRemainder;
    this.callbacks.onWakeDetected();
    this.callbacks.onStatusChange('capturing-command');
    this.callbacks.onInterimText(initialRemainder || 'Listening for your command...');

    if (initialRemainder.length >= 4) {
      // Single-breath utterance like "Hey Cherry open YouTube"
      this.singleBreathTimer = window.setTimeout(() => {
        this.finalizeCommand(this.commandBuffer);
      }, 1850);
    }

    // Hard cap so command window always returns to wake mode
    this.commandMaxTimer = window.setTimeout(() => {
      if (this.mode === 'command') {
        if (this.commandBuffer.trim().length > 1) {
          this.finalizeCommand(this.commandBuffer.trim());
        } else {
          this.abortCommandWindow();
        }
      }
    }, 9500);
  }

  private resetCommandSilenceTimer(latestText: string): void {
    if (this.commandSilenceTimer !== null) {
      clearTimeout(this.commandSilenceTimer);
    }
    if (this.singleBreathTimer !== null) {
      clearTimeout(this.singleBreathTimer);
      this.singleBreathTimer = null;
    }
    this.commandSilenceTimer = window.setTimeout(() => {
      this.finalizeCommand(latestText);
    }, 1850);
  }

  private finalizeCommand(text: string): void {
    this.clearCommandTimers();
    const cleaned = text.replace(/^listening for your command\.{0,3}$/i, '').trim();
    this.mode = 'wake';
    this.commandBuffer = '';
    this.callbacks.onInterimText('');

    if (!cleaned) {
      this.callbacks.onStatusChange('wake-armed');
      return;
    }

    // Temporarily pause while Gemini processes & speaks
    this.pauseForAssistantSpeech();
    this.callbacks.onCommandCaptured(cleaned);
  }

  private abortCommandWindow(): void {
    this.clearCommandTimers();
    this.mode = 'wake';
    this.commandBuffer = '';
    this.callbacks.onInterimText('');
    if (!this.isMuted && !this.isPausedForSpeech && this.isStarted) {
      this.callbacks.onStatusChange('wake-armed');
    }
  }

  private scheduleRestart(delayMs: number): void {
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
    }
    this.restartTimer = window.setTimeout(() => {
      this.spinUpRecognition();
    }, delayMs);
  }

  private stopRecognition(): void {
    if (this.recognition) {
      const old = this.recognition;
      this.recognition = null;
      old.onend = null;
      old.onresult = null;
      old.onerror = null;
      try {
        old.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }

  private clearCommandTimers(): void {
    if (this.commandSilenceTimer !== null) {
      clearTimeout(this.commandSilenceTimer);
      this.commandSilenceTimer = null;
    }
    if (this.commandMaxTimer !== null) {
      clearTimeout(this.commandMaxTimer);
      this.commandMaxTimer = null;
    }
    if (this.singleBreathTimer !== null) {
      clearTimeout(this.singleBreathTimer);
      this.singleBreathTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearCommandTimers();
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }
}
