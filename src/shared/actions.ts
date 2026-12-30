export type CharacterState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type CharacterId = 'cherry' | 'milo' | 'sora';

export type LanguageMode = 'auto' | 'en' | 'hi';

export type DetectedLanguage = 'en' | 'hi' | 'hinglish';

export type ActionType =
  | 'none'
  | 'open_youtube'
  | 'open_google'
  | 'web_search'
  | 'open_calculator'
  | 'open_app'
  | 'get_datetime'
  | 'create_reminder';

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  role: string;
  voice: 'Kore' | 'Zephyr' | 'Puck';
  accent: string;
  description: string;
}

export const CHARACTER_PROFILES: CharacterProfile[] = [
  {
    id: 'cherry',
    name: 'Cherry',
    role: 'Studio Companion',
    voice: 'Kore',
    accent: '#D12649',
    description: 'Warm, concise desktop companion with expressive blossom ribbon animations.',
  },
  {
    id: 'milo',
    name: 'Milo',
    role: 'Desk Bot',
    voice: 'Puck',
    accent: '#1E293B',
    description: 'Compact ceramic studio robot with responsive LED visor eyes and antenna signals.',
  },
  {
    id: 'sora',
    name: 'Sora',
    role: 'Fox Spirit',
    voice: 'Zephyr',
    accent: '#C2410C',
    description: 'Calm minimalist kitsune avatar with animated ear twitches and scarf accents.',
  },
];

export interface ApprovedApp {
  id: string;
  name: string;
  windowsTarget: string;
  windowsArgs: string[];
  description: string;
}

export const APPROVED_APPS: ApprovedApp[] = [
  {
    id: 'notepad',
    name: 'Notepad',
    windowsTarget: 'notepad.exe',
    windowsArgs: [],
    description: 'Quick plain-text notes editor',
  },
  {
    id: 'vscode',
    name: 'Visual Studio Code',
    windowsTarget: 'code.cmd',
    windowsArgs: [],
    description: 'Source code editor and workspace',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    windowsTarget: 'spotify:',
    windowsArgs: [],
    description: 'Music and podcast desktop client',
  },
  {
    id: 'explorer',
    name: 'File Explorer',
    windowsTarget: 'explorer.exe',
    windowsArgs: [],
    description: 'Windows files and folders browser',
  },
  {
    id: 'paint',
    name: 'Paint',
    windowsTarget: 'mspaint.exe',
    windowsArgs: [],
    description: 'Quick sketch and image annotation tool',
  },
  {
    id: 'settings',
    name: 'Windows Settings',
    windowsTarget: 'ms-settings:',
    windowsArgs: [],
    description: 'System preferences and display controls',
  },
  {
    id: 'terminal',
    name: 'Windows Terminal',
    windowsTarget: 'wt.exe',
    windowsArgs: [],
    description: 'PowerShell and command console',
  },
  {
    id: 'clock',
    name: 'Clock & Alarms',
    windowsTarget: 'ms-clock:',
    windowsArgs: [],
    description: 'Windows timers, stopwatch, and alarms',
  },
];

export interface ActionDefinition {
  type: Exclude<ActionType, 'none'>;
  label: string;
  description: string;
  windowsHandler: string;
  webBehavior: string;
  defaultEnabled: boolean;
  sampleVoice: string;
}

export const ACTION_REGISTRY: ActionDefinition[] = [
  {
    type: 'open_youtube',
    label: 'Open YouTube',
    description: 'Launch YouTube homepage or search for a specific video query.',
    windowsHandler: 'shell.openExternal("https://www.youtube.com/...")',
    webBehavior: 'Generates safe launch card & optional tab open',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, open YouTube and search lofi study music',
  },
  {
    type: 'open_google',
    label: 'Open Google',
    description: 'Launch Google homepage in the default browser.',
    windowsHandler: 'shell.openExternal("https://www.google.com")',
    webBehavior: 'Generates safe launch card & optional tab open',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, Google kholo',
  },
  {
    type: 'web_search',
    label: 'Search Online',
    description: 'Perform a web search using an encoded HTTPS query URL.',
    windowsHandler: 'shell.openExternal("https://www.google.com/search?q=...")',
    webBehavior: 'Builds sanitized search link ready to open',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, search for weather in New Delhi today',
  },
  {
    type: 'open_calculator',
    label: 'Open Calculator',
    description: 'Launch Windows Calculator or open the built-in desktop calculator.',
    windowsHandler: 'execFile("calc.exe")',
    webBehavior: 'Opens interactive floating Calculator widget',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, calculator khol do',
  },
  {
    type: 'open_app',
    label: 'Open Approved Apps',
    description: 'Launch only pre-approved Windows applications from the allowlist.',
    windowsHandler: 'execFile(APPROVED_APPS[id].windowsTarget)',
    webBehavior: 'Confirms validated Electron IPC dispatch',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, open Notepad',
  },
  {
    type: 'get_datetime',
    label: 'Date & Time',
    description: 'Speak and display the current local date, day, and time.',
    windowsHandler: 'Local Intl.DateTimeFormat() clock lookup',
    webBehavior: 'Reads live system clock and replies aloud',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, abhi kya time hua hai?',
  },
  {
    type: 'create_reminder',
    label: 'Create Reminders',
    description: 'Save a persistent reminder and announce it aloud when due.',
    windowsHandler: 'Local reminders store + Windows Toast notification',
    webBehavior: 'Persists reminder + fires due-time spoken alert',
    defaultEnabled: true,
    sampleVoice: 'Hey Cherry, remind me in 10 minutes to drink water',
  },
];

export interface AssistantAction {
  type: ActionType;
  query?: string;
  appId?: string;
  appName?: string;
  url?: string;
  reminderTitle?: string;
  reminderTime?: string;
  executedInPrototype?: boolean;
  blockedReason?: string;
  desktopCommandPreview?: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAt: string;
  completed: boolean;
  createdAt: string;
  notified?: boolean;
}

export interface ConversationEntry {
  id: string;
  timestamp: string;
  userText: string;
  replyText: string;
  detectedLanguage: DetectedLanguage;
  action: AssistantAction;
  source: 'wake-voice' | 'typed';
}

export function buildSafeActionUrl(type: ActionType, query?: string): string | undefined {
  const cleaned = typeof query === 'string' ? query.trim().slice(0, 200) : '';
  if (type === 'open_youtube') {
    if (cleaned) {
      return `https://www.youtube.com/results?search_query=${encodeURIComponent(cleaned)}`;
    }
    return 'https://www.youtube.com';
  }
  if (type === 'open_google') {
    if (cleaned) {
      return `https://www.google.com/search?q=${encodeURIComponent(cleaned)}`;
    }
    return 'https://www.google.com';
  }
  if (type === 'web_search' && cleaned) {
    return `https://www.google.com/search?q=${encodeURIComponent(cleaned)}`;
  }
  return undefined;
}

export function findApprovedApp(appId?: string): ApprovedApp | undefined {
  if (!appId) return undefined;
  const normalized = appId.trim().toLowerCase();
  return APPROVED_APPS.find((app) => app.id === normalized);
}

export function isValidSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const WAKE_PHRASES_HINT = [
  'hey cherry',
  'hey cheri',
  'hey cherie',
  'hay cherry',
  'he cherry',
  'hey jerry',
  'hey sherry',
  'a cherry',
  'hi cherry',
  'hello cherry',
  'hey ceri',
  'हे चेरी',
  'अरे चेरी',
  'हाय चेरी',
];
