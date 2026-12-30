import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface BlueprintFile {
  id: string;
  path: string;
  role: string;
  content: string;
}

const BLUEPRINT_FILES: BlueprintFile[] = [
  {
    id: 'main',
    path: 'electron/main.ts',
    role: 'Frameless transparent always-on-top window, system tray, click-through overlay, global mute shortcut (Ctrl+Shift+M), and offline wake-word startup.',
    content: `// Summary of real file saved at /electron/main.ts
mainWindow = new BrowserWindow({
  width: 320,
  height: 360,
  transparent: true,
  frame: false,
  alwaysOnTop: true,
  skipTaskbar: true,
  resizable: false,
  webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  },
});

wakeBridge = new LocalWakeWordBridge({
  engine: 'openwakeword', // or 'porcupine'
  keyword: 'hey_cherry',
  onWakeDetected: () => {
    if (!isMuted) {
      mainWindow?.webContents.send('cherry:wake-detected', {
        timestamp: new Date().toISOString(),
      });
    }
  },
});

globalShortcut.register('CommandOrControl+Shift+M', toggleMute);
ipcMain.handle('cherry:execute-action', (_e, payload) =>
  executeValidatedAction(payload)
);`,
  },
  {
    id: 'wake',
    path: 'electron/wakeWordBridge.ts',
    role: 'Dedicated offline wake-word worker interface (OpenWakeWord ONNX or Picovoice Porcupine). Keeps continuous microphone audio strictly local in RAM.',
    content: `// Summary of real file saved at /electron/wakeWordBridge.ts
export class LocalWakeWordBridge extends EventEmitter {
  // Continuously checks 16kHz mono PCM frames in RAM only.
  // ZERO continuous audio is sent to Gemini or any cloud API.
  // Recommended Windows adapters:
  //   1. OpenWakeWord via onnxruntime-node (hey_cherry.onnx)
  //   2. Picovoice Porcupine (@picovoice/porcupine-node + pvrecorder-node)
  public start(): void { ... }
  public setMuted(muted: boolean): void { ... }
  public stop(): void { ... }
}`,
  },
  {
    id: 'actions',
    path: 'electron/actions.ts',
    role: 'Strict allowlisted Node.js desktop action executor using execFile (never shell strings) and validated HTTPS URLs via shell.openExternal.',
    content: `// Summary of real file saved at /electron/actions.ts
switch (payload.type) {
  case 'open_youtube':
  case 'open_google':
  case 'web_search': {
    const url = buildSafeActionUrl(payload.type, payload.query);
    if (!url || !isValidSafeHttpsUrl(url)) return { ok: false, message: 'Blocked URL' };
    await shell.openExternal(url);
    return { ok: true, message: \`Opened \${url}\` };
  }
  case 'open_calculator':
    execFile('calc.exe', [], { windowsHide: false }, ...);
  case 'open_app': {
    const app = findApprovedApp(payload.appId);
    if (!app) return { ok: false, message: 'Not on allowlist.' };
    return app.windowsTarget.includes(':')
      ? shell.openExternal(app.windowsTarget)
      : execFile(app.windowsTarget, app.windowsArgs, ...);
  }
}`,
  },
  {
    id: 'preload',
    path: 'electron/preload.ts',
    role: 'Hardened contextBridge exposing only typed IPC methods with zero raw Node.js access in the renderer.',
    content: `// Summary of real file saved at /electron/preload.ts
contextBridge.exposeInMainWorld('cherryDesktop', {
  executeAction: (payload) => ipcRenderer.invoke('cherry:execute-action', payload),
  setMuted: (muted) => ipcRenderer.invoke('cherry:set-muted', muted),
  setIgnoreMouseEvents: (ignore) => ipcRenderer.send('cherry:set-ignore-mouse', ignore),
  onWakeDetected: (cb) => ipcRenderer.on('cherry:wake-detected', (_e, d) => cb(d)),
  onMuteChanged: (cb) => ipcRenderer.on('cherry:mute-changed', (_e, m) => cb(m)),
});`,
  },
  {
    id: 'builder',
    path: 'electron-builder.json',
    role: 'Windows x64 NSIS installer configuration outputting release/CHERRY-Setup-${version}.exe.',
    content: `{
  "appId": "com.cherry.assistant",
  "productName": "CHERRY",
  "directories": { "output": "release" },
  "files": ["dist/**/*", "dist-electron/**/*"],
  "win": {
    "target": [{ "target": "nsis", "arch": ["x64"] }],
    "artifactName": "CHERRY-Setup-\${version}.\${ext}"
  },
  "nsis": {
    "oneClick": false,
    "allowToChangeInstallationDirectory": true,
    "createDesktopShortcut": true,
    "runAfterFinish": true
  }
}`,
  },
];

const PACKAGING_COMMAND = `npm install -D electron electron-builder @picovoice/porcupine-node @picovoice/pvrecorder-node
npm run build
npx tsc -p tsconfig.electron.json
npx electron-builder --win --config electron-builder.json`;

export function ElectronBlueprintView() {
  const [selectedId, setSelectedId] = useState('main');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeFile = BLUEPRINT_FILES.find((f) => f.id === selectedId) ?? BLUEPRINT_FILES[0];

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-[#111827] text-balance">
          Windows Electron Architecture
        </h1>
        <p className="text-[15px] leading-relaxed text-[#475569]">
          This repository includes ready-to-package Electron files inside <code className="font-mono text-[13px] text-[#111827]">/electron</code> so the exact same React UI and shared action validator ship as a frameless Windows desktop companion.
        </p>
      </div>

      {/* 3-step pipeline summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-[#E2E6ED] py-6">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#64748B]">01. Local Wake Word</div>
          <div className="text-base font-semibold text-[#111827]">OpenWakeWord / Porcupine</div>
          <p className="text-xs leading-relaxed text-[#475569]">
            Runs offline in a Node worker thread. Zero continuous audio leaves the Windows PC until “Hey Cherry” triggers.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#64748B]">02. Intelligence Layer</div>
          <div className="text-base font-semibold text-[#111827]">Server-Side Gemini API</div>
          <p className="text-xs leading-relaxed text-[#475569]">
            Only the finalized text command is sent to the backend proxy for English, Hindi, or Hinglish intent parsing and TTS.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#64748B]">03. Native Execution</div>
          <div className="text-base font-semibold text-[#111827]">Validated IPC Allowlist</div>
          <p className="text-xs leading-relaxed text-[#475569]">
            Renderer has no Node.js access. Only allowlisted executables via <code className="font-mono text-[11px]">execFile</code> and HTTPS links run.
          </p>
        </div>
      </div>

      {/* Interactive file explorer */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEFF4] w-fit max-w-full overflow-x-auto">
          {BLUEPRINT_FILES.map((file) => (
            <button
              key={file.id}
              type="button"
              onClick={() => setSelectedId(file.id)}
              className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedId === file.id
                  ? 'bg-white text-[#111827] shadow-sm font-medium'
                  : 'text-[#64748B] hover:text-[#111827]'
              }`}
            >
              {file.path}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2E6ED] bg-[#F8F9FB]">
            <div className="space-y-1">
              <div className="text-sm font-mono font-medium text-[#111827]">{activeFile.path}</div>
              <p className="text-xs text-[#475569] leading-relaxed">{activeFile.role}</p>
            </div>
            <button
              type="button"
              onClick={() => copyText(activeFile.id, activeFile.content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DCE3] bg-white text-xs font-medium text-[#111827] hover:bg-[#F1F5F9] transition-colors shrink-0 whitespace-nowrap"
            >
              {copiedKey === activeFile.id ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === activeFile.id ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="p-5 overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[#E2E8F0] bg-[#0F172A]">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </section>

      {/* Windows build command */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#111827]">Build Windows Installer</h2>
          <button
            type="button"
            onClick={() => copyText('cmd', PACKAGING_COMMAND)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DCE3] bg-white text-xs font-medium text-[#111827] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
          >
            {copiedKey === 'cmd' ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'cmd' ? 'Copied' : 'Copy commands'}
          </button>
        </div>
        <pre className="p-5 rounded-xl overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[#E2E8F0] bg-[#0F172A]">
          <code>{PACKAGING_COMMAND}</code>
        </pre>
      </section>
    </div>
  );
}
