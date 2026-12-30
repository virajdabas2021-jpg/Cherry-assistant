import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopActionPayload, DesktopActionResult } from './actions';

export interface CherryDesktopBridge {
  executeAction: (payload: DesktopActionPayload) => Promise<DesktopActionResult>;
  setMuted: (muted: boolean) => Promise<boolean>;
  setIgnoreMouseEvents: (ignore: boolean) => void;
  getAppVersion: () => Promise<string>;
  onWakeDetected: (callback: (data: { timestamp: string }) => void) => () => void;
  onMuteChanged: (callback: (muted: boolean) => void) => () => void;
}

const bridge: CherryDesktopBridge = {
  executeAction: (payload) => ipcRenderer.invoke('cherry:execute-action', payload),
  setMuted: (muted) => ipcRenderer.invoke('cherry:set-muted', muted),
  setIgnoreMouseEvents: (ignore) => ipcRenderer.send('cherry:set-ignore-mouse', ignore),
  getAppVersion: () => ipcRenderer.invoke('cherry:get-app-version'),
  onWakeDetected: (callback) => {
    const handler = (_event: unknown, data: { timestamp: string }) => callback(data);
    ipcRenderer.on('cherry:wake-detected', handler);
    return () => ipcRenderer.removeListener('cherry:wake-detected', handler);
  },
  onMuteChanged: (callback) => {
    const handler = (_event: unknown, muted: boolean) => callback(muted);
    ipcRenderer.on('cherry:mute-changed', handler);
    return () => ipcRenderer.removeListener('cherry:mute-changed', handler);
  },
};

contextBridge.exposeInMainWorld('cherryDesktop', bridge);
