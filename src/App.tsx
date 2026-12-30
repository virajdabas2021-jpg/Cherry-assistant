import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Youtube,
} from 'lucide-react';
import {
  ACTION_REGISTRY,
  CHARACTER_PROFILES,
  type ActionType,
  type AssistantAction,
  type CharacterId,
  type CharacterState,
  type ConversationEntry,
  type DetectedLanguage,
  type LanguageMode,
  type ReminderItem,
} from './shared/actions';
import { LocalWakeWordEngine, type MicStatus } from './lib/wakeWordEngine';
import { playWakeChime, speakAssistantText, stopAssistantAudio } from './lib/audioPlayer';
import { FloatingCompanion } from './components/FloatingCompanion';
import { CalculatorWidget } from './components/CalculatorWidget';
import { ActionsRegistryView } from './components/ActionsRegistryView';
import { RemindersView } from './components/RemindersView';
import { ElectronBlueprintView } from './components/ElectronBlueprintView';

type AppTab = 'assistant' | 'actions' | 'reminders' | 'electron';

const WALLPAPER_URL = '/src/assets/images/desktop_wallpaper_stage_1798610329781.jpg';

const SAMPLE_COMMANDS = [
  { label: 'EN · YouTube', text: 'open YouTube and search lofi beats' },
  { label: 'Hinglish · Time', text: 'abhi kya time hua hai?' },
  { label: 'Hinglish · Calc', text: 'calculator khol do' },
  { label: 'EN · Reminder', text: 'remind me in 10 minutes to drink water' },
];

const INITIAL_ENABLED_ACTIONS: Record<Exclude<ActionType, 'none'>, boolean> = ACTION_REGISTRY.reduce(
  (acc, item) => {
    acc[item.type] = item.defaultEnabled;
    return acc;
  },
  {} as Record<Exclude<ActionType, 'none'>, boolean>
);

function getMicStatusLabel(status: MicStatus): string {
  switch (status) {
    case 'wake-armed':
      return 'Listening for "Cherry"';
    case 'capturing-command':
      return 'Hearing command…';
    case 'paused-speaking':
      return 'Paused while speaking';
    case 'muted':
      return 'Microphone muted';
    case 'permission-denied':
      return 'Mic permission blocked';
    case 'permission-needed':
      return 'Enable mic for wake word';
    case 'unsupported':
      return 'Speech API unavailable';
    default:
      return 'Starting local engine…';
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('assistant');
  const [characterId, setCharacterId] = useState<CharacterId>(() => {
    const saved = localStorage.getItem('cherry:character');
    return saved === 'milo' || saved === 'sora' ? saved : 'cherry';
  });
  const [previewState, setPreviewState] = useState<CharacterState | null>(null);
  const [liveState, setLiveState] = useState<CharacterState>('idle');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('auto');
  const [ttsMuted, setTtsMuted] = useState(false);

  const [micStatus, setMicStatus] = useState<MicStatus>('initializing');
  const [audioLevel, setAudioLevel] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const [enabledActions, setEnabledActions] = useState<Record<Exclude<ActionType, 'none'>, boolean>>(
    () => {
      try {
        const saved = localStorage.getItem('cherry:enabled-actions');
        if (saved) {
          return { ...INITIAL_ENABLED_ACTIONS, ...JSON.parse(saved) };
        }
      } catch {
        // Use defaults
      }
      return INITIAL_ENABLED_ACTIONS;
    }
  );

  const [history, setHistory] = useState<ConversationEntry[]>([]);
  const [typedInput, setTypedInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [bubbleText, setBubbleText] = useState<string | null>(
    'Say "Cherry" anytime — no clicking needed.'
  );
  const [lastSpoken, setLastSpoken] = useState<{ text: string; lang: DetectedLanguage } | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [remindersLoading, setRemindersLoading] = useState(true);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [toast, setToast] = useState<{ text: string; actionUrl?: string; actionLabel?: string } | null>(null);
  const [clockText, setClockText] = useState(() =>
    new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date())
  );
  const [dateText, setDateText] = useState(() =>
    new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(
      new Date()
    )
  );

  const [companionPos, setCompanionPos] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('cherry:pos');
      if (saved) {
        const parsed = JSON.parse(saved) as { x: number; y: number };
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return parsed;
        }
      }
    } catch {
      // Fallback below
    }
    return { x: 240, y: 110 };
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LocalWakeWordEngine | null>(null);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const historyRef = useRef<ConversationEntry[]>([]);
  const characterIdRef = useRef<CharacterId>(characterId);
  const languageModeRef = useRef<LanguageMode>(languageMode);
  const enabledActionsRef = useRef(enabledActions);
  const ttsMutedRef = useRef(ttsMuted);

  const activeProfile =
    CHARACTER_PROFILES.find((c) => c.id === characterId) ?? CHARACTER_PROFILES[0];
  const displayState: CharacterState = previewState ?? liveState;

  useEffect(() => {
    historyRef.current = history;
  }, [history]);
  useEffect(() => {
    characterIdRef.current = characterId;
    localStorage.setItem('cherry:character', characterId);
  }, [characterId]);
  useEffect(() => {
    languageModeRef.current = languageMode;
    engineRef.current?.setLanguageMode(languageMode);
  }, [languageMode]);
  useEffect(() => {
    enabledActionsRef.current = enabledActions;
    localStorage.setItem('cherry:enabled-actions', JSON.stringify(enabledActions));
  }, [enabledActions]);
  useEffect(() => {
    ttsMutedRef.current = ttsMuted;
  }, [ttsMuted]);
  useEffect(() => {
    localStorage.setItem('cherry:pos', JSON.stringify(companionPos));
  }, [companionPos]);

  const showToast = useCallback((text: string, actionUrl?: string, actionLabel?: string) => {
    setToast({ text, actionUrl, actionLabel });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5200);
  }, []);

  // Load persisted reminders
  const loadReminders = useCallback(async () => {
    try {
      const res = await fetch('/api/reminders');
      if (res.ok) {
        const data = (await res.json()) as { reminders?: ReminderItem[] };
        if (Array.isArray(data.reminders)) {
          setReminders(data.reminders);
        }
      }
    } catch {
      // Quietly keep existing list
    } finally {
      setRemindersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  // Live clock tick
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setClockText(
        new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(now)
      );
      setDateText(
        new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(
          now
        )
      );
    }, 15000);
    return () => clearInterval(id);
  }, []);

  const speakAndReturnToWake = useCallback(
    async (text: string, lang: DetectedLanguage) => {
      const profile =
        CHARACTER_PROFILES.find((c) => c.id === characterIdRef.current) ?? CHARACTER_PROFILES[0];
      setLastSpoken({ text, lang });

      if (ttsMutedRef.current) {
        setLiveState('idle');
        engineRef.current?.resumeAfterAssistantSpeech();
        return;
      }

      setLiveState('speaking');
      engineRef.current?.pauseForAssistantSpeech();
      await speakAssistantText(text, profile.voice, lang);
      setLiveState('idle');
      engineRef.current?.resumeAfterAssistantSpeech();
    },
    []
  );

  // Core Gemini text command processor (never streams continuous audio!)
  const processCommand = useCallback(
    async (transcript: string, source: 'wake-voice' | 'typed') => {
      const cleaned = transcript.trim();
      if (!cleaned) return;

      setPreviewState(null);
      setApiError(null);
      setIsProcessing(true);
      setLiveState('thinking');
      setBubbleText(`Thinking about “${cleaned}”`);
      engineRef.current?.pauseForAssistantSpeech();

      const profile =
        CHARACTER_PROFILES.find((c) => c.id === characterIdRef.current) ?? CHARACTER_PROFILES[0];
      const activeActionList = Object.entries(enabledActionsRef.current)
        .filter(([, enabled]) => enabled)
        .map(([key]) => key);

      const recentContext = historyRef.current.slice(0, 3).reverse().flatMap((entry) => [
        { role: 'user' as const, text: entry.userText },
        { role: 'assistant' as const, text: entry.replyText },
      ]);

      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: cleaned,
            characterName: profile.name,
            languageMode: languageModeRef.current,
            enabledActions: activeActionList,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            currentDateTime: new Date().toLocaleString(),
            history: recentContext,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          detectedLanguage?: DetectedLanguage;
          action?: AssistantAction;
          createdReminder?: ReminderItem;
          timestamp?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Assistant request failed.');
        }

        const replyText = data.reply || 'Done.';
        const detectedLanguage = data.detectedLanguage || 'en';
        const action = data.action || { type: 'none' as ActionType };

        // Execute validated prototype actions
        if (action.type === 'open_calculator') {
          setCalculatorOpen(true);
          showToast('Opened Calculator');
        } else if (action.type === 'open_youtube' || action.type === 'open_google' || action.type === 'web_search') {
          if (action.url) {
            window.open(action.url, '_blank', 'noopener,noreferrer');
            showToast(
              `Ready to open ${action.type === 'open_youtube' ? 'YouTube' : action.type === 'open_google' ? 'Google' : 'Search'}`,
              action.url,
              'Open Link'
            );
          }
        } else if (action.type === 'open_app' && action.appName) {
          showToast(`${action.appName} validated for Windows Electron launch`);
        } else if (action.type === 'create_reminder' && data.createdReminder) {
          setReminders((prev) =>
            [...prev, data.createdReminder!].sort(
              (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
            )
          );
          showToast(`Reminder saved: ${data.createdReminder.title}`);
        }

        const newEntry: ConversationEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: data.timestamp || new Date().toISOString(),
          userText: cleaned,
          replyText,
          detectedLanguage,
          action,
          source,
        };

        setHistory((prev) => [newEntry, ...prev].slice(0, 20));
        setBubbleText(replyText);
        setIsProcessing(false);

        await speakAndReturnToWake(replyText, detectedLanguage);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to reach assistant backend.';
        setApiError(msg);
        setBubbleText('I hit a quick snag. Try saying that again.');
        setIsProcessing(false);
        setLiveState('idle');
        engineRef.current?.resumeAfterAssistantSpeech();
      }
    },
    [showToast, speakAndReturnToWake]
  );

  // Check due reminders and announce aloud
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      for (const item of reminders) {
        if (item.completed || announcedIdsRef.current.has(item.id)) continue;
        const dueMs = new Date(item.dueAt).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= now && now - dueMs < 10 * 60 * 1000) {
          announcedIdsRef.current.add(item.id);
          const announcement = `Reminder: ${item.title}`;
          setBubbleText(announcement);
          showToast(announcement);
          playWakeChime();
          speakAndReturnToWake(announcement, 'en');
        }
      }
    };
    const timer = window.setInterval(checkDue, 15000);
    return () => clearInterval(timer);
  }, [reminders, showToast, speakAndReturnToWake]);

  // Boot local hands-free wake-word engine immediately on load
  useEffect(() => {
    const engine = new LocalWakeWordEngine({
      onStatusChange: (status) => {
        setMicStatus(status);
        if (status === 'capturing-command') {
          setLiveState('listening');
        } else if (status === 'wake-armed' || status === 'muted') {
          setLiveState((curr) => (curr === 'listening' ? 'idle' : curr));
        }
      },
      onAudioLevel: (level) => setAudioLevel(level),
      onInterimText: (text) => setInterimText(text),
      onWakeDetected: () => {
        setPreviewState(null);
        playWakeChime();
        setLiveState('listening');
        setBubbleText("I'm listening…");
      },
      onCommandCaptured: (transcript) => {
        processCommand(transcript, 'wake-voice');
      },
      onErrorMessage: (msg) => setMicError(msg),
    });

    engineRef.current = engine;
    engine.setLanguageMode(languageModeRef.current);
    engine.start();

    return () => {
      stopAssistantAudio();
      engine.destroy();
      engineRef.current = null;
    };
  }, [processCommand]);

  const handleToggleMic = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (micStatus === 'wake-armed' || micStatus === 'capturing-command' || micStatus === 'paused-speaking') {
      engine.stopAndMute();
      setLiveState('idle');
    } else {
      await engine.unmuteAndStart();
    }
  };

  const handleToggleAction = (type: Exclude<ActionType, 'none'>) => {
    setEnabledActions((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const handleCreateReminder = async (title: string, dueAt: string) => {
    const res = await fetch('/api/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, dueAt }),
    });
    if (!res.ok) throw new Error('Create failed');
    const data = (await res.json()) as { reminder: ReminderItem };
    setReminders((prev) =>
      [...prev, data.reminder].sort(
        (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
      )
    );
    showToast(`Reminder saved: ${data.reminder.title}`);
  };

  const handleToggleReminder = async (id: string, completed: boolean) => {
    const res = await fetch(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { reminder: ReminderItem };
    setReminders((prev) => prev.map((item) => (item.id === id ? data.reminder : item)));
  };

  const handleDeleteReminder = async (id: string) => {
    const res = await fetch(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) return;
    setReminders((prev) => prev.filter((item) => item.id !== id));
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedInput.trim() || isProcessing) return;
    const text = typedInput.trim();
    setTypedInput('');
    processCommand(text, 'typed');
  };

  const isMicActive =
    micStatus === 'wake-armed' || micStatus === 'capturing-command' || micStatus === 'paused-speaking';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 px-6 bg-white/95 backdrop-blur-md border-b border-[#E2E6ED] flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D12649] rounded"
        >
          CHERRY
        </button>

        <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
          {(
            [
              { id: 'assistant', label: 'Assistant' },
              { id: 'actions', label: 'Actions' },
              { id: 'reminders', label: 'Reminders' },
              { id: 'electron', label: 'Electron' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === nav.id
                  ? 'text-[#111827] border-[#D12649]'
                  : 'text-[#64748B] border-transparent hover:text-[#111827]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleToggleMic}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D12649] focus-visible:ring-offset-2 ${
            isMicActive
              ? 'bg-[#111827] text-white hover:bg-[#1E293B]'
              : 'bg-[#D12649] text-white hover:bg-[#B31D3D]'
          }`}
        >
          {isMicActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          {isMicActive ? 'Mute Mic' : 'Enable Mic'}
        </button>
      </header>

      {/* Main content area */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'assistant' && (
          <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Desktop Stage Canvas (8 cols) */}
            <section
              ref={stageRef}
              aria-label="Desktop character stage"
              className="lg:col-span-8 relative min-h-[520px] lg:min-h-[640px] rounded-2xl overflow-hidden border border-[#DDE1E8] bg-[#E8ECF2]"
            >
              {!wallpaperFailed ? (
                <img
                  src={WALLPAPER_URL}
                  alt="Minimalist Windows desktop stage backdrop"
                  referrerPolicy="no-referrer"
                  onError={() => setWallpaperFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#FCE7EE]" />
              )}

              {/* Subtle desktop overlay scrim for clean contrast */}
              <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-black/12 pointer-events-none" />

              {/* Left-edge functional desktop shortcut icons */}
              <div className="relative z-10 p-5 flex flex-col gap-4 w-fit">
                <a
                  href="https://www.youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col items-center gap-1.5 w-16 p-2 rounded-xl hover:bg-white/55 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/90 border border-[#E2E6ED] flex items-center justify-center text-[#D12649] shadow-sm">
                    <Youtube className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#1E293B]">YouTube</span>
                </a>

                <a
                  href="https://www.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col items-center gap-1.5 w-16 p-2 rounded-xl hover:bg-white/55 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/90 border border-[#E2E6ED] flex items-center justify-center text-[#334155] shadow-sm">
                    <Globe className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#1E293B]">Google</span>
                </a>

                <button
                  type="button"
                  onClick={() => setCalculatorOpen(true)}
                  className="group flex flex-col items-center gap-1.5 w-16 p-2 rounded-xl hover:bg-white/55 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/90 border border-[#E2E6ED] flex items-center justify-center text-[#334155] shadow-sm">
                    <Calculator className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#1E293B]">Calc</span>
                </button>
              </div>

              {/* Draggable Virtual Character Companion */}
              <FloatingCompanion
                characterId={characterId}
                characterName={activeProfile.name}
                characterState={displayState}
                micStatus={micStatus}
                audioLevel={audioLevel}
                bubbleText={bubbleText}
                interimText={interimText}
                position={companionPos}
                onPositionChange={setCompanionPos}
                containerRef={stageRef}
                canReplay={Boolean(lastSpoken)}
                onReplayLast={() => {
                  if (lastSpoken) speakAndReturnToWake(lastSpoken.text, lastSpoken.lang);
                }}
              />

              {/* Subtle simulated Windows taskbar strip at bottom of stage */}
              <div className="absolute bottom-0 inset-x-0 h-11 px-4 bg-white/75 backdrop-blur-md border-t border-white/60 flex items-center justify-between text-xs text-[#334155]">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-[#111827]">{getMicStatusLabel(micStatus)}</span>
                  <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B]">Drag {activeProfile.name} anywhere</span>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#334155]">
                  <span>{dateText}</span>
                  <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                  <span className="font-medium text-[#111827]">{clockText}</span>
                </div>
              </div>
            </section>

            {/* Control & Conversation Rail (4 cols) */}
            <aside className="lg:col-span-4 bg-white border border-[#E2E6ED] rounded-2xl flex flex-col overflow-hidden min-h-[520px] lg:min-h-[640px]">
              {/* Wake Word & Privacy Section */}
              <div className="p-5 space-y-4 border-b border-[#ECEFF4]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#111827]">Wake Engine</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Local listener · Zero continuous audio sent to Gemini
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!ttsMuted) stopAssistantAudio();
                      setTtsMuted((v) => !v);
                    }}
                    className="p-2 rounded-lg border border-[#E2E6ED] text-[#475569] hover:text-[#111827] hover:bg-[#F8F9FB] transition-colors shrink-0"
                    aria-label={ttsMuted ? 'Unmute assistant voice output' : 'Mute assistant voice output'}
                    title={ttsMuted ? 'Unmute voice replies' : 'Mute voice replies'}
                  >
                    {ttsMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                {/* Live local mic RMS bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#111827] flex items-center gap-1.5">
                      {micStatus === 'wake-armed' || micStatus === 'capturing-command' ? (
                        <Mic className="w-3.5 h-3.5 text-[#D12649]" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 text-[#94A3B8]" />
                      )}
                      {getMicStatusLabel(micStatus)}
                    </span>
                    <span className="text-[#64748B] font-mono tabular-nums text-[11px]">
                      {Math.round(audioLevel * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#ECEFF4] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D12649] transition-transform duration-75 origin-left"
                      style={{
                        transform: `scaleX(${
                          micStatus === 'wake-armed' || micStatus === 'capturing-command'
                            ? Math.max(0.03, audioLevel)
                            : 0
                        })`,
                      }}
                    />
                  </div>
                </div>

                {micError && (
                  <p className="text-xs leading-relaxed text-[#B31D3D] bg-[#FDF2F4] border border-[#F6CAD5] rounded-lg px-3 py-2">
                    {micError}
                  </p>
                )}

                {/* Language mode selector */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B]">Language</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F1F3F7]">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: 'en', label: 'EN' },
                        { id: 'hi', label: 'HI / Hinglish' },
                      ] as const
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setLanguageMode(lang.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          languageMode === lang.id
                            ? 'bg-white text-[#111827] shadow-sm'
                            : 'text-[#64748B] hover:text-[#111827]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Character picker */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B]">Character</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F1F3F7]">
                    {CHARACTER_PROFILES.map((profile) => (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => setCharacterId(profile.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          characterId === profile.id
                            ? 'bg-white text-[#111827] shadow-sm'
                            : 'text-[#64748B] hover:text-[#111827]'
                        }`}
                      >
                        {profile.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Animation state inspector */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B]">Pose</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F1F3F7]">
                    {(['idle', 'listening', 'thinking', 'speaking'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPreviewState((curr) => (curr === st ? null : st))}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                          displayState === st
                            ? 'bg-white text-[#111827] shadow-sm'
                            : 'text-[#64748B] hover:text-[#111827]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Transcript Feed */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {apiError && (
                  <p className="text-xs text-[#B31D3D] bg-[#FDF2F4] border border-[#F6CAD5] rounded-lg px-3 py-2">
                    {apiError}
                  </p>
                )}

                {history.length === 0 ? (
                  <div className="space-y-4 py-3">
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      Just say <span className="font-semibold text-[#111827]">“Cherry”</span> followed by a command in English, Hindi, or Hinglish—or try a quick test below:
                    </p>
                    <div className="space-y-1.5">
                      {SAMPLE_COMMANDS.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => processCommand(sample.text, 'typed')}
                          className="w-full text-left px-3 py-2 rounded-lg border border-[#E6E9EF] hover:border-[#D12649]/40 hover:bg-[#FDF2F4]/50 transition-colors"
                        >
                          <div className="text-[11px] text-[#64748B]">{sample.label}</div>
                          <div className="text-xs font-medium text-[#111827] mt-0.5 truncate">
                            “{sample.text}”
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F3F7]">
                    {history.map((entry) => (
                      <div key={entry.id} className="py-3 first:pt-0 space-y-1.5">
                        <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
                          <span>{entry.source === 'wake-voice' ? 'Wake voice' : 'Command'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{entry.detectedLanguage}</span>
                        </div>
                        <div className="text-xs font-medium text-[#334155]">“{entry.userText}”</div>
                        <div className="text-[13px] text-[#111827] leading-relaxed">
                          {entry.replyText}
                        </div>
                        {entry.action.url && (
                          <a
                            href={entry.action.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D12649] hover:text-[#B31D3D] mt-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open {entry.action.type === 'open_youtube' ? 'YouTube' : entry.action.type === 'open_google' ? 'Google' : 'Search Results'}
                          </a>
                        )}
                        {entry.action.desktopCommandPreview && !entry.action.url && (
                          <code className="block text-[11px] font-mono text-[#64748B] mt-1 truncate">
                            {entry.action.desktopCommandPreview}
                          </code>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Typed fallback input */}
              <form
                onSubmit={handleTypedSubmit}
                className="p-3.5 border-t border-[#ECEFF4] bg-[#FBFCFD] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  placeholder="Type a command to test (EN / Hindi / Hinglish)…"
                  className="flex-1 h-10 px-3 rounded-lg border border-[#D8DCE3] bg-white text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#D12649] focus:border-transparent"
                  maxLength={500}
                />
                <button
                  type="submit"
                  disabled={isProcessing || !typedInput.trim()}
                  aria-label="Send command"
                  className="h-10 w-10 rounded-lg bg-[#D12649] text-white flex items-center justify-center hover:bg-[#B31D3D] disabled:opacity-40 transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </aside>
          </div>
        )}

        {activeTab === 'actions' && (
          <ActionsRegistryView
            enabledActions={enabledActions}
            onToggleAction={handleToggleAction}
            onQuickOpenCalculator={() => setCalculatorOpen(true)}
            onRunSampleCommand={(text) => {
              setActiveTab('assistant');
              processCommand(text, 'typed');
            }}
          />
        )}

        {activeTab === 'reminders' && (
          <RemindersView
            reminders={reminders}
            isLoading={remindersLoading}
            onCreateReminder={handleCreateReminder}
            onToggleComplete={handleToggleReminder}
            onDeleteReminder={handleDeleteReminder}
          />
        )}

        {activeTab === 'electron' && <ElectronBlueprintView />}
      </main>

      {/* Keep companion accessible across non-stage tabs */}
      {activeTab !== 'assistant' && (
        <FloatingCompanion
          characterId={characterId}
          characterName={activeProfile.name}
          characterState={displayState}
          micStatus={micStatus}
          audioLevel={audioLevel}
          bubbleText={null}
          interimText={interimText}
          position={companionPos}
          onPositionChange={setCompanionPos}
          containerRef={stageRef}
          compact
        />
      )}

      {/* Draggable Working Calculator Widget */}
      <CalculatorWidget open={calculatorOpen} onClose={() => setCalculatorOpen(false)} />

      {/* Subtle Action Toast */}
      {toast && (
        <div
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#111827] text-white shadow-lg flex items-center gap-3 text-xs font-medium"
          role="status"
          aria-live="polite"
        >
          <span>{toast.text}</span>
          {toast.actionUrl && toast.actionLabel && (
            <a
              href={toast.actionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#FBA9BC] hover:text-white underline underline-offset-2 whitespace-nowrap"
            >
              {toast.actionLabel}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
