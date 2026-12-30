import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  APPROVED_APPS,
  buildSafeActionUrl,
  findApprovedApp,
  type ActionType,
  type AssistantAction,
  type DetectedLanguage,
  type ReminderItem,
} from './src/shared/actions.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Module-scope Gemini clients (per SDK guidelines)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const VALID_ACTION_TYPES = new Set<ActionType>([
  'none',
  'open_youtube',
  'open_google',
  'web_search',
  'open_calculator',
  'open_app',
  'get_datetime',
  'create_reminder',
]);

const VALID_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const VALID_LANGUAGES = new Set<DetectedLanguage>(['en', 'hi', 'hinglish']);

// Fixed, non-user-controlled persistence path
const DATA_DIR = path.resolve(process.cwd(), 'data');
const REMINDERS_FILE = path.resolve(DATA_DIR, 'reminders.json');

let remindersWriteChain: Promise<void> = Promise.resolve();

async function readReminders(): Promise<ReminderItem[]> {
  try {
    const raw = await fs.readFile(REMINDERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ReminderItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.dueAt === 'string' &&
          typeof item.completed === 'boolean' &&
          typeof item.createdAt === 'string'
      )
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      const seeded: ReminderItem[] = [
        {
          id: 'seed-standup',
          title: 'Stretch & grab a glass of water',
          dueAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
          completed: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'seed-review',
          title: 'Review Electron Windows build checklist',
          dueAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
          completed: false,
          createdAt: new Date().toISOString(),
        },
      ];
      await writeReminders(seeded);
      return seeded;
    }
    return [];
  }
}

async function writeReminders(items: ReminderItem[]): Promise<void> {
  remindersWriteChain = remindersWriteChain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tempFile = path.resolve(DATA_DIR, `reminders.${process.pid}.tmp`);
    await fs.writeFile(tempFile, JSON.stringify(items, null, 2), 'utf-8');
    await fs.rename(tempFile, REMINDERS_FILE);
  });
  return remindersWriteChain;
}

function validateIsoDate(input: unknown, fallbackMinutes = 15): string {
  if (typeof input === 'string' && input.trim()) {
    const parsed = new Date(input.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date(Date.now() + fallbackMinutes * 60 * 1000).toISOString();
}

function sanitizeHistory(raw: unknown): Array<{ role: 'user' | 'assistant'; text: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-6)
    .filter(
      (entry): entry is { role: 'user' | 'assistant'; text: string } =>
        Boolean(entry) &&
        (entry.role === 'user' || entry.role === 'assistant') &&
        typeof entry.text === 'string' &&
        entry.text.trim().length > 0
    )
    .map((entry) => ({ role: entry.role, text: entry.text.trim().slice(0, 300) }));
}

function buildSystemInstruction(
  characterName: string,
  languageMode: string,
  currentDateTime: string,
  timezone: string,
  enabledActions: Set<string>
): string {
  const allowedAppsList = APPROVED_APPS.map((a) => `- ${a.id}: ${a.name}`).join('\n');
  const activeActionsList = Array.from(enabledActions).join(', ');

  return `You are ${characterName}, a friendly, crisp, hands-free Windows desktop virtual character assistant.

Current local date/time: ${currentDateTime}
User timezone: ${timezone}
User language preference: ${languageMode}

Language understanding & reply style:
- Understand natural English, Hindi (Devanagari or Romanized), and Hinglish seamlessly.
- Match the user's language naturally:
  - If the user speaks English, reply concisely in warm natural English.
  - If the user speaks Hinglish (e.g., "YouTube kholo", "abhi kya time hua hai", "10 minute baad paani peene ka reminder laga do"), reply concisely in friendly Hinglish (Roman script, natural Hindi + English mix).
  - If the user speaks pure Hindi in Devanagari, reply concisely in natural Hindi (Devanagari).
  - If languageMode is explicitly "hi", prefer natural Hinglish/Hindi. If "en", prefer English.
- Keep "reply" short and conversational (1 to 2 short sentences max) so it sounds effortless when spoken aloud via text-to-speech. Do not use markdown, asterisks, or emojis in "reply".

Safety & desktop action allowlist:
You may only propose actions from this enabled list: ${activeActionsList || 'none'}.
Allowed action types:
- "none": Pure conversation or question answer.
- "open_youtube": User wants to open YouTube or play/search something on YouTube. Put optional search terms in "query".
- "open_google": User wants to open Google homepage.
- "web_search": User wants to search the web for information. Put search query in "query".
- "open_calculator": User wants to open Calculator / calc / do quick calculator launch.
- "open_app": User wants to open an approved Windows desktop application. Set "appId" strictly to one of:
${allowedAppsList}
- "get_datetime": User asks for the current date, day, or time. Also include the exact formatted time/date in "reply".
- "create_reminder": User asks to set a reminder or alarm. Set "reminderTitle" (short plain text) and "reminderTime" as an ISO 8601 timestamp computed accurately relative to Current local date/time (${currentDateTime}).

If the user asks to run arbitrary commands, delete files, hack, or open an unapproved app, set action.type to "none" and politely explain you only run approved safe desktop actions.
Always output strict JSON matching the requested schema.`;
}

function buildDesktopCommandPreview(action: AssistantAction): string | undefined {
  switch (action.type) {
    case 'open_youtube':
      return `shell.openExternal("${action.url ?? 'https://www.youtube.com'}")`;
    case 'open_google':
      return `shell.openExternal("${action.url ?? 'https://www.google.com'}")`;
    case 'web_search':
      return `shell.openExternal("${action.url ?? 'https://www.google.com'}")`;
    case 'open_calculator':
      return 'execFile("calc.exe")';
    case 'open_app': {
      const app = findApprovedApp(action.appId);
      if (!app) return undefined;
      return app.windowsTarget.includes(':')
        ? `shell.openExternal("${app.windowsTarget}")`
        : `execFile("${app.windowsTarget}")`;
    }
    case 'get_datetime':
      return 'local.clock.now()';
    case 'create_reminder':
      return `reminders.create("${action.reminderTitle ?? 'Reminder'}")`;
    default:
      return undefined;
  }
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check (never leaks secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    service: 'CHERRY Assistant Backend',
  });
});

// Reminders CRUD
app.get('/api/reminders', async (_req, res) => {
  try {
    const items = await readReminders();
    res.json({ reminders: items });
  } catch (err) {
    console.error('Failed to read reminders:', err);
    res.status(500).json({ error: 'Unable to load reminders.' });
  }
});

app.post('/api/reminders', async (req, res) => {
  try {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!rawTitle || rawTitle.length > 160) {
      res.status(400).json({ error: 'Reminder title is required (1-160 characters).' });
      return;
    }
    const dueAt = validateIsoDate(req.body?.dueAt, 15);
    const items = await readReminders();
    const newItem: ReminderItem = {
      id: crypto.randomUUID(),
      title: rawTitle,
      dueAt,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    items.push(newItem);
    items.sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
    await writeReminders(items);
    res.status(201).json({ reminder: newItem });
  } catch (err) {
    console.error('Failed to create reminder:', err);
    res.status(500).json({ error: 'Unable to save reminder.' });
  }
});

app.patch('/api/reminders/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 80) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const items = await readReminders();
    const idx = items.findIndex((item) => item.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    const current = items[idx];
    const updated: ReminderItem = {
      ...current,
      title:
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 160)
          : current.title,
      dueAt: typeof req.body?.dueAt === 'string' ? validateIsoDate(req.body.dueAt, 15) : current.dueAt,
      completed: typeof req.body?.completed === 'boolean' ? req.body.completed : current.completed,
      notified: typeof req.body?.notified === 'boolean' ? req.body.notified : current.notified,
    };
    items[idx] = updated;
    items.sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
    await writeReminders(items);
    res.json({ reminder: updated });
  } catch (err) {
    console.error('Failed to update reminder:', err);
    res.status(500).json({ error: 'Unable to update reminder.' });
  }
});

app.delete('/api/reminders/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const items = await readReminders();
    const filtered = items.filter((item) => item.id !== id);
    if (filtered.length === items.length) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    await writeReminders(filtered);
    res.json({ deleted: true, id });
  } catch (err) {
    console.error('Failed to delete reminder:', err);
    res.status(500).json({ error: 'Unable to delete reminder.' });
  }
});

// Core Gemini Assistant endpoint (text command ONLY — no continuous mic streaming!)
app.post('/api/assistant', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Check Settings > Secrets.',
    });
    return;
  }

  const rawTranscript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
  if (!rawTranscript || rawTranscript.length > 500) {
    res.status(400).json({ error: 'Voice command transcript must be between 1 and 500 characters.' });
    return;
  }

  const characterName =
    typeof req.body?.characterName === 'string' && req.body.characterName.trim()
      ? req.body.characterName.trim().slice(0, 30)
      : 'Cherry';
  const languageMode =
    req.body?.languageMode === 'en' || req.body?.languageMode === 'hi' ? req.body.languageMode : 'auto';
  const timezone =
    typeof req.body?.timezone === 'string' && req.body.timezone.trim()
      ? req.body.timezone.trim().slice(0, 64)
      : 'UTC';
  const currentDateTime =
    typeof req.body?.currentDateTime === 'string' && req.body.currentDateTime.trim()
      ? req.body.currentDateTime.trim().slice(0, 80)
      : new Date().toISOString();

  const rawEnabledActions: string[] = Array.isArray(req.body?.enabledActions)
    ? req.body.enabledActions.filter((a: unknown): a is string => typeof a === 'string')
    : [
        'open_youtube',
        'open_google',
        'web_search',
        'open_calculator',
        'open_app',
        'get_datetime',
        'create_reminder',
      ];
  const enabledActions = new Set<string>(
    rawEnabledActions.filter((type: string) => VALID_ACTION_TYPES.has(type as ActionType) && type !== 'none')
  );

  const history = sanitizeHistory(req.body?.history);
  const historyPrompt =
    history.length > 0
      ? `Recent context:\n${history.map((h) => `${h.role === 'user' ? 'User' : characterName}: ${h.text}`).join('\n')}\n\n`
      : '';

  try {
    const startedAt = Date.now();
    // Fast path: very simple commands skip Gemini
    const simple = rawTranscript.toLowerCase().replace(/[.!?,]/g, '').trim()
      .replace(/^(?:(?:hey|hi|hay|hello) )?(?:cherry|milo|sora) /, '')
      .replace(/ (?:please|khol do|kholo na|khol)$/, (m) => (m === ' please' ? '' : ' kholo'));
    const yt = simple.match(/^open youtube and search (?:for )?(.+)$/);
    // "play ..." : find the first YouTube video and open it directly
    const play = simple.match(/^(?:(?:open )?youtube (?:and |pe |par )?)?play (.+)$/)
      ?? simple.match(/^(?:youtube (?:pe |par )?)?(.+?) (?:chalao|chala do|bajao|baja do)$/);
    let videoUrl: string | undefined;
    let song = '';
    if (play) {
      song = /^(a |any |some |koi )?(song|gaana|gana|music)$/.test(play[1]) ? 'latest hindi songs' : play[1];
      const ytKey = process.env.YOUTUBE_API_KEY;
      if (ytKey) {
        try {
          const found = await fetch(
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&q=${encodeURIComponent(song)}&key=${ytKey}`
          );
          const body = (await found.json()) as { items?: { id?: { videoId?: string } }[]; error?: { message?: string } };
          const id = body.items?.[0]?.id?.videoId;
          if (id) videoUrl = `https://www.youtube.com/watch?v=${id}`;
          else console.log('YouTube search problem:', body.error?.message ?? 'no video found');
        } catch (e) {
          console.log('YouTube search failed:', e);
        }
      } else {
        console.log('YOUTUBE_API_KEY missing in .env');
      }
    }

    const quick = play
      ? { type: 'open_youtube', query: song, reply: videoUrl ? `Playing ${song}.` : `Showing results for ${song}.` }
      : yt
      ? { type: 'open_youtube', query: yt[1], reply: `Searching YouTube for ${yt[1]}.` }
      : /^(open youtube|youtube kholo)$/.test(simple)
        ? { type: 'open_youtube', reply: 'Opening YouTube.' }
        : /^(open google|google kholo)$/.test(simple)
          ? { type: 'open_google', reply: 'Opening Google.' }
          : /^(open calculator|calculator kholo)$/.test(simple)
            ? { type: 'open_calculator', reply: 'Opening Calculator.' }
            : null;

    const interaction = quick
      ? {
          output_text: JSON.stringify({
            reply: quick.reply,
            detectedLanguage: simple.includes('kholo') ? 'hinglish' : 'en',
            action: { type: quick.type, query: 'query' in quick ? quick.query : undefined },
          }),
        }
      : await ai.interactions.create({
      model: 'gemini-helium',
      input: `${historyPrompt}User command: "${rawTranscript}"`,
      system_instruction: buildSystemInstruction(
        characterName,
        languageMode,
        currentDateTime,
        timezone,
        enabledActions
      ),
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Concise, friendly spoken response in English, Hindi, or Hinglish.',
            },
            detectedLanguage: {
              type: 'string',
              enum: ['en', 'hi', 'hinglish'],
              description: 'Language of the user command and reply.',
            },
            action: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: [
                    'none',
                    'open_youtube',
                    'open_google',
                    'web_search',
                    'open_calculator',
                    'open_app',
                    'get_datetime',
                    'create_reminder',
                  ],
                },
                query: { type: 'string', description: 'Search query if applicable.' },
                appId: { type: 'string', description: 'Allowlisted app id if open_app.' },
                reminderTitle: { type: 'string', description: 'Short reminder title if create_reminder.' },
                reminderTime: {
                  type: 'string',
                  description: 'ISO 8601 timestamp if create_reminder.',
                },
              },
              required: ['type'],
            },
          },
          required: ['reply', 'detectedLanguage', 'action'],
        },
      },
    });

    console.log(`Gemini reply time: ${Date.now() - startedAt} ms`);

    const jsonText = interaction.output_text?.trim() ?? '';
    if (!jsonText) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    let parsed: {
      reply?: unknown;
      detectedLanguage?: unknown;
      action?: {
        type?: unknown;
        query?: unknown;
        appId?: unknown;
        reminderTitle?: unknown;
        reminderTime?: unknown;
      };
    };
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      res.status(502).json({ error: 'Assistant response could not be parsed cleanly.' });
      return;
    }

    const detectedLanguage: DetectedLanguage =
      typeof parsed.detectedLanguage === 'string' && VALID_LANGUAGES.has(parsed.detectedLanguage as DetectedLanguage)
        ? (parsed.detectedLanguage as DetectedLanguage)
        : 'en';

    const replyText =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim().slice(0, 500)
        : 'Done!';

    const proposedType: ActionType =
      typeof parsed.action?.type === 'string' && VALID_ACTION_TYPES.has(parsed.action.type as ActionType)
        ? (parsed.action.type as ActionType)
        : 'none';

    let finalAction: AssistantAction = { type: 'none' };
    let finalReply = replyText;
    let createdReminder: ReminderItem | undefined;

    if (proposedType !== 'none' && !enabledActions.has(proposedType)) {
      finalAction = {
        type: 'none',
        blockedReason: `Action "${proposedType}" is currently disabled in Actions policy.`,
      };
      finalReply =
        detectedLanguage === 'en'
          ? `That action is disabled in your Actions policy right now. Enable it anytime if you want me to run it.`
          : `Ye action abhi Actions policy me disabled hai. Zarurat ho to use enable kar sakte ho.`;
    } else if (proposedType === 'open_youtube' || proposedType === 'open_google' || proposedType === 'web_search') {
      const query = typeof parsed.action?.query === 'string' ? parsed.action.query.trim().slice(0, 200) : '';
      const url = videoUrl ?? buildSafeActionUrl(proposedType, query);
      finalAction = {
        type: proposedType,
        query: query || undefined,
        url,
        executedInPrototype: true,
      };
    } else if (proposedType === 'open_calculator') {
      finalAction = {
        type: 'open_calculator',
        executedInPrototype: true,
      };
    } else if (proposedType === 'open_app') {
      const approved = findApprovedApp(
        typeof parsed.action?.appId === 'string' ? parsed.action.appId : undefined
      );
      if (approved) {
        finalAction = {
          type: 'open_app',
          appId: approved.id,
          appName: approved.name,
          executedInPrototype: true,
        };
      } else {
        finalAction = {
          type: 'none',
          blockedReason: 'Requested application is not on the approved desktop allowlist.',
        };
        finalReply =
          detectedLanguage === 'en'
            ? `That app isn't on my approved desktop list yet.`
            : `Ye app meri approved desktop list me nahi hai.`;
      }
    } else if (proposedType === 'get_datetime') {
      finalAction = {
        type: 'get_datetime',
        executedInPrototype: true,
      };
    } else if (proposedType === 'create_reminder') {
      const title =
        typeof parsed.action?.reminderTitle === 'string' && parsed.action.reminderTitle.trim()
          ? parsed.action.reminderTitle.trim().slice(0, 160)
          : rawTranscript.slice(0, 120);
      const dueAt = validateIsoDate(parsed.action?.reminderTime, 15);
      const items = await readReminders();
      createdReminder = {
        id: crypto.randomUUID(),
        title,
        dueAt,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      items.push(createdReminder);
      items.sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
      await writeReminders(items);
      finalAction = {
        type: 'create_reminder',
        reminderTitle: title,
        reminderTime: dueAt,
        executedInPrototype: true,
      };
    }

    finalAction.desktopCommandPreview = buildDesktopCommandPreview(finalAction);

    res.json({
      reply: finalReply,
      detectedLanguage,
      action: finalAction,
      createdReminder,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error('Gemini assistant error:', err);
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      res.status(429).json({ error: 'Gemini rate limit reached. Please wait a moment and try again.' });
      return;
    }
    res.status(500).json({ error: 'Could not reach Gemini assistant right now.' });
  }
});

// Gemini TTS endpoint (returns WAV base64 audio from gemini-3.8-flash-lite-tts)
app.post('/api/tts', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 600) {
    res.status(400).json({ error: 'TTS text must be between 1 and 600 characters.' });
    return;
  }

  const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';
  const voice = VALID_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
  const lang = req.body?.language === 'hi' ? 'hi-IN' : 'en-US';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, clear, friendly desktop voice assistant, natural pacing',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: lang,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'TTS did not return audio data.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    console.error('Gemini TTS error:', err);
    res.status(502).json({ error: 'Gemini TTS unavailable; use browser speech synthesis fallback.' });
  }
});

// Mount Vite middleware in dev, static dist in prod
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CHERRY server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CHERRY server:', err);
  process.exit(1);
});
