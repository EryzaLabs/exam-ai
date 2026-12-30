import { Platform } from 'react-native';
import * as Speech from 'expo-speech';

export type VoiceLang = 'en' | 'hi';

interface SpeakOptions {
  stepId?: string;
  language: VoiceLang;
  onStart?: () => void;
  onDone?: () => void;
  onError?: () => void;
}

const STEP_AUDIO_PREFIX: Record<string, string> = {
  'exam-switcher': 'home-exam-switcher',
  'search-bar': 'home-search-bar',
  'hero-cta': 'home-hero-cta',
  'nav-practice': 'home-nav-practice',
  'nav-vidya': 'home-nav-vidya',
  'nav-analytics': 'home-nav-analytics',
  'guest-change-exam': 'guest-change-exam',
  'guest-hero-cta': 'guest-hero-cta',
  'guest-sample-preview': 'guest-sample-preview',
  'guest-test-list': 'guest-test-list',
};

// Bundled offline MP3 map for native iOS / Android playback
const NATIVE_WALKTHROUGH_AUDIO: Record<string, number> =
  Platform.OS === 'web'
    ? {}
    : {
        'home-exam-switcher-en': require('../public/audio/walkthrough/home-exam-switcher-en.mp3'),
        'home-exam-switcher-hi': require('../public/audio/walkthrough/home-exam-switcher-hi.mp3'),
        'home-search-bar-en': require('../public/audio/walkthrough/home-search-bar-en.mp3'),
        'home-search-bar-hi': require('../public/audio/walkthrough/home-search-bar-hi.mp3'),
        'home-hero-cta-en': require('../public/audio/walkthrough/home-hero-cta-en.mp3'),
        'home-hero-cta-hi': require('../public/audio/walkthrough/home-hero-cta-hi.mp3'),
        'home-nav-practice-en': require('../public/audio/walkthrough/home-nav-practice-en.mp3'),
        'home-nav-practice-hi': require('../public/audio/walkthrough/home-nav-practice-hi.mp3'),
        'home-nav-vidya-en': require('../public/audio/walkthrough/home-nav-vidya-en.mp3'),
        'home-nav-vidya-hi': require('../public/audio/walkthrough/home-nav-vidya-hi.mp3'),
        'home-nav-analytics-en': require('../public/audio/walkthrough/home-nav-analytics-en.mp3'),
        'home-nav-analytics-hi': require('../public/audio/walkthrough/home-nav-analytics-hi.mp3'),
        'guest-change-exam-en': require('../public/audio/walkthrough/guest-change-exam-en.mp3'),
        'guest-change-exam-hi': require('../public/audio/walkthrough/guest-change-exam-hi.mp3'),
        'guest-hero-cta-en': require('../public/audio/walkthrough/guest-hero-cta-en.mp3'),
        'guest-hero-cta-hi': require('../public/audio/walkthrough/guest-hero-cta-hi.mp3'),
        'guest-sample-preview-en': require('../public/audio/walkthrough/guest-sample-preview-en.mp3'),
        'guest-sample-preview-hi': require('../public/audio/walkthrough/guest-sample-preview-hi.mp3'),
        'guest-test-list-en': require('../public/audio/walkthrough/guest-test-list-en.mp3'),
        'guest-test-list-hi': require('../public/audio/walkthrough/guest-test-list-hi.mp3'),
      };

let activePlaybackId = 0;
let activeWebAudio: HTMLAudioElement | null = null;
let activeNativePlayer: any = null;
let activeNativeSubscription: { remove: () => void } | null = null;

function getWalkthroughAudioUrl(stepId: string | undefined, language: VoiceLang): string | null {
  if (!stepId) return null;
  const prefix = STEP_AUDIO_PREFIX[stepId];
  if (!prefix) return null;
  return `/audio/walkthrough/${prefix}-${language}.mp3`;
}

function getNativeWalkthroughSource(stepId: string | undefined, language: VoiceLang): number | null {
  if (!stepId) return null;
  const prefix = STEP_AUDIO_PREFIX[stepId];
  if (!prefix) return null;
  return NATIVE_WALKTHROUGH_AUDIO[`${prefix}-${language}`] ?? null;
}

function speakWithNativeTts(text: string, myId: number, options: SpeakOptions): void {
  const { language, onStart, onDone, onError } = options;
  if (!text.trim()) return;
  try {
    Speech.speak(text, {
      language: language === 'hi' ? 'hi-IN' : 'en-IN',
      rate: language === 'hi' ? 0.94 : 0.98,
      pitch: 1.05,
      onStart: () => {
        if (myId === activePlaybackId) onStart?.();
      },
      onDone: () => {
        if (myId === activePlaybackId) onDone?.();
      },
      onStopped: () => {
        if (myId === activePlaybackId) onDone?.();
      },
      onError: () => {
        if (myId === activePlaybackId) onError?.();
      },
    });
  } catch {
    onError?.();
  }
}

export const VidyaVoiceService = {
  isSupported(): boolean {
    if (Platform.OS === 'web') {
      return typeof window !== 'undefined' && typeof Audio !== 'undefined';
    }
    return true;
  },

  stop(): void {
    activePlaybackId++;
    try {
      if (Platform.OS === 'web') {
        if (activeWebAudio) {
          activeWebAudio.pause();
          activeWebAudio.currentTime = 0;
          activeWebAudio.onplaying = null;
          activeWebAudio.onended = null;
          activeWebAudio.onerror = null;
          activeWebAudio = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } else {
        if (activeNativeSubscription) {
          activeNativeSubscription.remove();
          activeNativeSubscription = null;
        }
        if (activeNativePlayer) {
          activeNativePlayer.pause?.();
          activeNativePlayer.remove?.();
          activeNativePlayer = null;
        }
        Speech.stop();
      }
    } catch {
      // Safe no-op
    }
  },

  speak(text: string, options: SpeakOptions): void {
    this.stop();

    const myId = ++activePlaybackId;
    const { stepId, language, onStart, onDone, onError } = options;

    if (Platform.OS === 'web') {
      const audioUrl = getWalkthroughAudioUrl(stepId, language);
      if (audioUrl && typeof Audio !== 'undefined') {
        try {
          const audio = new Audio(audioUrl);
          activeWebAudio = audio;

          audio.onplaying = () => {
            if (myId === activePlaybackId) {
              onStart?.();
            }
          };
          audio.onended = () => {
            if (myId === activePlaybackId) {
              activeWebAudio = null;
              onDone?.();
            }
          };
          audio.onerror = () => {
            if (myId === activePlaybackId) {
              activeWebAudio = null;
              onError?.();
            }
          };

          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise.catch(() => {
              // Autoplay blocked before user gesture — fail silently and let user tap Play
              if (myId === activePlaybackId) {
                activeWebAudio = null;
                onError?.();
              }
            });
          }
          return;
        } catch {
          onError?.();
          return;
        }
      }

      onError?.();
      return;
    }

    // Native iOS / Android: play bundled pre-recorded walkthrough MP3 via expo-audio
    const nativeSource = getNativeWalkthroughSource(stepId, language);
    if (nativeSource !== null) {
      try {
        const { createAudioPlayer } = require('expo-audio');
        const player = createAudioPlayer(nativeSource);
        activeNativePlayer = player;
        let started = false;

        activeNativeSubscription = player.addListener('playbackStatusUpdate', (status: any) => {
          if (myId !== activePlaybackId) return;
          if (status?.playing && !started) {
            started = true;
            onStart?.();
          }
          if (status?.didJustFinish) {
            activeNativeSubscription?.remove();
            activeNativeSubscription = null;
            activeNativePlayer?.remove?.();
            activeNativePlayer = null;
            onDone?.();
          }
        });

        player.play();
        if (!started && myId === activePlaybackId) {
          started = true;
          onStart?.();
        }
        return;
      } catch {
        activeNativeSubscription?.remove();
        activeNativeSubscription = null;
        activeNativePlayer?.remove?.();
        activeNativePlayer = null;
        // Fall through to expo-speech only if MP3 playback fails
      }
    }

    speakWithNativeTts(text, myId, options);
  },
};

export default VidyaVoiceService;
