import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

type GeminiTtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

const ALLOWED_VOICES = new Set<GeminiTtsVoice>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
]);

const MAX_TEXT_CHARS = 600;
const MAX_STYLE_CHARS = 180;
const MAX_CACHE_ENTRIES = 240;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated module-scope audioAi using v1beta as required by Gemini 3.8 TTS Interactions API
const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const audioAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAudioCache = new Map<string, Buffer>();
const ttsInFlight = new Map<string, Promise<Buffer | null>>();

function makeCacheKey(voice: GeminiTtsVoice, style: string, text: string): string {
  return `${voice}::${style}::${text}`;
}

function setCachedWav(key: string, wav: Buffer): void {
  if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, wav);
}

async function synthesizeTtsWav(
  text: string,
  voice: GeminiTtsVoice,
  style: string
): Promise<Buffer | null> {
  if (!audioAi) return null;

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice,
        },
      ],
    },
    store: false,
  });

  const base64Data = interaction.output_audio?.data;
  if (!base64Data) return null;
  return Buffer.from(base64Data, 'base64');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/tts/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(audioAi),
      cachedLines: ttsAudioCache.size,
    });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      text?: unknown;
      voice?: unknown;
      style?: unknown;
    };

    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Missing required text field' });
      return;
    }
    const text = rawText.slice(0, MAX_TEXT_CHARS);

    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice: GeminiTtsVoice = ALLOWED_VOICES.has(requestedVoice as GeminiTtsVoice)
      ? (requestedVoice as GeminiTtsVoice)
      : 'Charon';

    const rawStyle = typeof body.style === 'string' ? body.style.trim() : '';
    const style = (
      rawStyle || 'Epic cinematic fantasy game narrator, warm and expressive'
    ).slice(0, MAX_STYLE_CHARS);

    const key = makeCacheKey(voice, style, text);
    const cached = ttsAudioCache.get(key);
    if (cached) {
      res
        .status(200)
        .set({
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'X-TTS-Cache': 'HIT',
        })
        .send(cached);
      return;
    }

    if (!audioAi) {
      res.status(503).json({
        error: 'TTS synthesis unavailable because server GEMINI_API_KEY is not configured.',
      });
      return;
    }

    try {
      let pending = ttsInFlight.get(key);
      if (!pending) {
        pending = synthesizeTtsWav(text, voice, style).finally(() => {
          ttsInFlight.delete(key);
        });
        ttsInFlight.set(key, pending);
      }

      const wavBuffer = await pending;
      if (!wavBuffer || wavBuffer.length === 0) {
        res.status(502).json({ error: 'TTS model returned empty audio output.' });
        return;
      }

      setCachedWav(key, wavBuffer);
      res
        .status(200)
        .set({
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'X-TTS-Cache': 'MISS',
        })
        .send(wavBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS request failed';
      console.error('[TTS Error]', msg);
      res.status(502).json({ error: 'Failed to synthesize story voice line.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production bundle missing. Run npm run build.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Verdant Clash 3D server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
