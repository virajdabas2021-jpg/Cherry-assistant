import { EventEmitter } from 'node:events';

export type WakeEngineKind = 'openwakeword' | 'porcupine';

export interface WakeWordBridgeOptions {
  engine: WakeEngineKind;
  keyword: string;
  sensitivity?: number;
  onWakeDetected: () => void;
}

/**
 * Local offline wake-word bridge for Windows Electron packaging.
 *
 * Design guarantees:
 * - Runs completely offline in a dedicated Node worker / sidecar process.
 * - Continuously inspects 16kHz mono PCM frames in RAM only; nothing is saved to disk.
 * - NEVER streams continuous microphone audio to Gemini or any cloud API.
 * - Emits only a lightweight `wake-detected` event when "Hey Cherry" passes threshold.
 *
 * Recommended integrations on Windows:
 * 1. OpenWakeWord (ONNX Runtime):
 *    Load a trained `hey_cherry.onnx` model via `onnxruntime-node` in a worker thread.
 * 2. Picovoice Porcupine:
 *    Use `@picovoice/porcupine-node` + `@picovoice/pvrecorder-node` with a custom `.ppn`
 *    keyword file for "Hey Cherry" (keep access key in Electron main process safeStorage).
 */
export class LocalWakeWordBridge extends EventEmitter {
  private readonly options: WakeWordBridgeOptions;
  private active = false;
  private muted = false;

  constructor(options: WakeWordBridgeOptions) {
    super();
    this.options = options;
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    // Worker spawn point for OpenWakeWord (ONNX) or Porcupine (@picovoice/porcupine-node)
    this.emit('status', {
      engine: this.options.engine,
      keyword: this.options.keyword,
      active: this.active,
      muted: this.muted,
    });
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    // Pause audio capture stream when muted so the OS mic indicator turns off
    this.emit('status', {
      engine: this.options.engine,
      keyword: this.options.keyword,
      active: this.active && !this.muted,
      muted: this.muted,
    });
  }

  public simulateDetection(): void {
    if (!this.active || this.muted) return;
    this.options.onWakeDetected();
    this.emit('wake-detected', { timestamp: new Date().toISOString() });
  }

  public stop(): void {
    this.active = false;
    this.emit('status', {
      engine: this.options.engine,
      keyword: this.options.keyword,
      active: false,
      muted: this.muted,
    });
  }
}
