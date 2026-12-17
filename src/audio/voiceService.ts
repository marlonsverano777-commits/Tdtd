import {
  buildVoiceCacheKey,
  estimateVoiceDurationMs,
  resolveStoryVoicePreset,
} from './voiceConfig';

export interface CutsceneVoiceRequest {
  speaker: string;
  text: string;
  mood?: string;
  muted?: boolean;
  fallbackDurationMs?: number;
  postSpeechPauseMs?: number;
  onDurationReady?: (totalMs: number) => void;
  onComplete?: () => void;
}

const blobUrlCache = new Map<string, string>();
const inFlightFetchCache = new Map<string, Promise<string | null>>();

let activePlayToken = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeTimerId: number | null = null;

export function stopCutsceneVoice(): void {
  activePlayToken += 1;
  if (activeTimerId !== null) {
    window.clearTimeout(activeTimerId);
    activeTimerId = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.onloadedmetadata = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
}

export async function fetchCachedVoiceUrl(
  speaker: string,
  text: string,
  mood?: string
): Promise<string | null> {
  const cleanText = text.trim();
  if (!cleanText) return null;

  const { voice, style } = resolveStoryVoicePreset(speaker, mood);
  const key = buildVoiceCacheKey(cleanText, voice, style);
  const cached = blobUrlCache.get(key);
  if (cached) return cached;

  let pending = inFlightFetchCache.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, voice, style }),
        });
        if (!resp.ok) return null;
        const blob = await resp.blob();
        if (!blob || blob.size === 0) return null;
        const url = URL.createObjectURL(blob);
        blobUrlCache.set(key, url);
        return url;
      } catch {
        return null;
      } finally {
        inFlightFetchCache.delete(key);
      }
    })();
    inFlightFetchCache.set(key, pending);
  }
  return pending;
}

export function prefetchCutsceneLines(
  lines: Array<{ speaker: string; text: string; mood?: string }>
): void {
  for (const item of lines) {
    void fetchCachedVoiceUrl(item.speaker, item.text, item.mood);
  }
}

export function playCutsceneVoice(req: CutsceneVoiceRequest): () => void {
  stopCutsceneVoice();
  const token = activePlayToken;
  const fallbackMs = Math.max(
    2500,
    req.fallbackDurationMs ?? estimateVoiceDurationMs(req.text)
  );
  const postPauseMs = req.postSpeechPauseMs ?? 650;

  let finished = false;
  const finishOnce = () => {
    if (finished || token !== activePlayToken) return;
    finished = true;
    req.onComplete?.();
  };

  const scheduleFallbackTimer = (ms: number) => {
    if (token !== activePlayToken || finished) return;
    if (activeTimerId !== null) window.clearTimeout(activeTimerId);
    req.onDurationReady?.(ms);
    activeTimerId = window.setTimeout(() => {
      finishOnce();
    }, ms);
  };

  // Start fallback timer immediately so subtitles always remain responsive & timed
  scheduleFallbackTimer(fallbackMs);

  if (req.muted) {
    return () => {
      if (token === activePlayToken) stopCutsceneVoice();
    };
  }

  void (async () => {
    const url = await fetchCachedVoiceUrl(req.speaker, req.text, req.mood);
    if (!url || token !== activePlayToken || finished) return;

    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      activeAudioEl = audio;

      audio.onloadedmetadata = () => {
        if (token !== activePlayToken || finished) return;
        const durSec = audio.duration;
        if (Number.isFinite(durSec) && durSec > 0.25) {
          const totalMs = Math.round(durSec * 1000) + postPauseMs;
          // Extend safety timeout beyond audio duration + pause
          if (activeTimerId !== null) window.clearTimeout(activeTimerId);
          req.onDurationReady?.(totalMs);
          activeTimerId = window.setTimeout(() => {
            finishOnce();
          }, totalMs + 1400);
        }
      };

      audio.onended = () => {
        if (token !== activePlayToken || finished) return;
        if (activeTimerId !== null) window.clearTimeout(activeTimerId);
        activeTimerId = window.setTimeout(() => {
          finishOnce();
        }, postPauseMs);
      };

      audio.onerror = () => {
        // Fallback timer already keeps subtitle pacing alive
      };

      await audio.play();
    } catch {
      // Browser autoplay restriction or decode failure: fallback timer handles smooth progression
    }
  })();

  return () => {
    if (token === activePlayToken) {
      stopCutsceneVoice();
    }
  };
}
