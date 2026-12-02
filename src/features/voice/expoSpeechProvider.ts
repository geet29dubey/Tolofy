import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import type { SpeechCallbacks, SpeechErrorCode, SpeechProvider } from './speech';

const mapError = (code: string): SpeechErrorCode => {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'permission-denied';
  if (code === 'no-speech' || code === 'speech-timeout') return 'no-speech';
  if (code === 'network') return 'network';
  if (code === 'language-not-supported') return 'not-available';
  return 'other';
};

/** Android/iOS recogniser via expo-speech-recognition (Web Speech API on web). */
export const expoSpeechProvider: SpeechProvider = {
  async isAvailable() {
    try {
      return ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  },
  async requestPermission() {
    const r = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return r.granted;
  },
  async start(lang, cb: SpeechCallbacks) {
    const subs = [
      ExpoSpeechRecognitionModule.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) cb.onFinal(text);
        else cb.onPartial(text);
      }),
      ExpoSpeechRecognitionModule.addListener('error', (e) => cb.onError(mapError(e.error))),
      ExpoSpeechRecognitionModule.addListener('end', () => {
        subs.forEach((s) => s.remove());
        cb.onEnd();
      }),
    ];
    ExpoSpeechRecognitionModule.start({
      lang,
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      // Hinglish sentences: the hi-IN model also returns romanised names and numbers.
      androidIntentOptions: { EXTRA_LANGUAGE_MODEL: 'web_search' },
    });
    return () => ExpoSpeechRecognitionModule.stop();
  },
};
