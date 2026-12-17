export type StoryTtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface VoicePreset {
  voice: StoryTtsVoice;
  style: string;
}

const SPEAKER_VOICE_MAP: Record<string, VoicePreset> = {
  Narrator: {
    voice: 'Charon',
    style: 'Epic fantasy chronicle narrator, warm, cinematic, resonant, measured pacing',
  },
  'Sprout Knight': {
    voice: 'Puck',
    style: 'Brave young heroic knight commander, resolute, clear, uplifting',
  },
  'Commander Sprout': {
    voice: 'Puck',
    style: 'Heroic vanguard champion, confident, inspiring battle cry',
  },
  'Sanctuary Guide': {
    voice: 'Kore',
    style: 'Wise botanical codex sage, gentle, clear, informative',
  },
  'Pip, the Hedge Scout': {
    voice: 'Puck',
    style: 'Cocky playful garden scout rival, brisk, boastful energy',
  },
  'Bram, the Shellwright': {
    voice: 'Fenrir',
    style: 'Heavy armored tactician, gruff, deliberate, calculating tone',
  },
  'Lyra, the Spore Weaver': {
    voice: 'Zephyr',
    style: 'Clever mystical botanist tactician, poised, sharp, enigmatic',
  },
  'Kael, the Gale Runner': {
    voice: 'Puck',
    style: 'Fast tempest duelist, confident, brisk tempo',
  },
  'Vespera, the Iron Botanist': {
    voice: 'Kore',
    style: 'Cold analytical master strategist, crisp, precise, commanding',
  },
  'Malakor, the Blight Sovereign': {
    voice: 'Fenrir',
    style: 'Deep imposing overlord villain, dramatic, imperious, menacing',
  },
};

export function resolveStoryVoicePreset(speaker: string, mood?: string): VoicePreset {
  const base = SPEAKER_VOICE_MAP[speaker] || SPEAKER_VOICE_MAP.Narrator;
  if (mood && mood.trim()) {
    return {
      voice: base.voice,
      style: `${base.style}, ${mood.trim()}`,
    };
  }
  return base;
}

export function buildVoiceCacheKey(text: string, voice: StoryTtsVoice, style: string): string {
  return `${voice}::${style}::${text.trim()}`;
}

export function estimateVoiceDurationMs(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const rawMs = words * 425 + 1500;
  return Math.max(4200, Math.min(13500, rawMs));
}
