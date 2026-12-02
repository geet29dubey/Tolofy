/**
 * Speech-to-text behind an interface so the provider can change (on-device
 * recogniser today; a server STT endpoint later) without touching screens.
 */
export interface SpeechCallbacks {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (code: SpeechErrorCode) => void;
  onEnd: () => void;
}

export type SpeechErrorCode = 'not-available' | 'permission-denied' | 'no-speech' | 'network' | 'other';

export interface SpeechProvider {
  isAvailable(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  /** Starts listening; returns a stop function. */
  start(lang: 'hi-IN' | 'en-IN', cb: SpeechCallbacks): Promise<() => void>;
}
