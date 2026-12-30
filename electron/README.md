# CHERRY — Windows Electron Packaging Guide

This folder prepares the React + Express/Node prototype for packaging as a native Windows desktop assistant with an always-on-top transparent character window and offline wake-word activation.

## Architecture Overview

1. **Local Wake-Word Layer (`electron/wakeWordBridge.ts`)**
   - Runs **offline** in the background via OpenWakeWord (ONNX) or Picovoice Porcupine (`@picovoice/porcupine-node`).
   - Audio stays in memory; zero audio is streamed to Gemini continuously.
   - Emits `cherry:wake-detected` over Electron IPC only when **"Hey Cherry"** is heard.

2. **Hardened Electron Main & Preload (`electron/main.ts`, `electron/preload.ts`)**
   - Frameless, transparent, always-on-top window with mouse click-through (`setIgnoreMouseEvents`).
   - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
   - System tray menu + global mute shortcut (`Ctrl+Shift+M`).

3. **Validated Desktop Automation (`electron/actions.ts`)**
   - Strict allowlist imported directly from `src/shared/actions.ts`.
   - Uses `child_process.execFile` (never `exec` shell strings) and validated HTTPS URLs via `shell.openExternal`.

## Windows Build Steps

```bash
# 1. Install Electron packaging dependencies
npm install -D electron electron-builder @picovoice/porcupine-node @picovoice/pvrecorder-node

# 2. Build the React frontend
npm run build

# 3. Compile electron/*.ts into dist-electron/
npx tsc -p tsconfig.electron.json

# 4. Package Windows NSIS installer
npx electron-builder --win --config electron-builder.json
```

## API Key Handling on Desktop

Never bundle `GEMINI_API_KEY` inside the Windows renderer build. Route desktop requests through your hosted CHERRY backend proxy (recommended), or store a user-supplied key encrypted at rest using Electron `safeStorage.encryptString()` inside the main process only.
