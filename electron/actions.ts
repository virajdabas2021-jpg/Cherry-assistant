import { execFile } from 'node:child_process';
import { shell } from 'electron';
import {
  buildSafeActionUrl,
  findApprovedApp,
  isValidSafeHttpsUrl,
  type ActionType,
} from '../src/shared/actions';

export interface DesktopActionPayload {
  type: ActionType;
  query?: string;
  appId?: string;
}

export interface DesktopActionResult {
  ok: boolean;
  message: string;
}

/**
 * Strictly validated Windows desktop action executor.
 * Uses execFile (never shell strings / exec) and allowlisted HTTPS URLs only.
 */
export async function executeValidatedAction(
  payload: DesktopActionPayload
): Promise<DesktopActionResult> {
  if (!payload || typeof payload.type !== 'string') {
    return { ok: false, message: 'Invalid action payload.' };
  }

  switch (payload.type) {
    case 'open_youtube':
    case 'open_google':
    case 'web_search': {
      const url = buildSafeActionUrl(payload.type, payload.query);
      if (!url || !isValidSafeHttpsUrl(url)) {
        return { ok: false, message: 'Blocked non-HTTPS or empty URL.' };
      }
      await shell.openExternal(url);
      return { ok: true, message: `Opened ${url}` };
    }

    case 'open_calculator': {
      return new Promise((resolve) => {
        execFile('calc.exe', [], { windowsHide: false }, (err) => {
          if (err) {
            resolve({ ok: false, message: 'Could not launch Windows Calculator.' });
          } else {
            resolve({ ok: true, message: 'Launched Windows Calculator.' });
          }
        });
      });
    }

    case 'open_app': {
      const app = findApprovedApp(payload.appId);
      if (!app) {
        return { ok: false, message: 'Application is not on the approved allowlist.' };
      }

      if (app.windowsTarget.includes(':')) {
        await shell.openExternal(app.windowsTarget);
        return { ok: true, message: `Opened ${app.name}.` };
      }

      return new Promise((resolve) => {
        execFile(app.windowsTarget, app.windowsArgs, { windowsHide: false }, (err) => {
          if (err) {
            resolve({ ok: false, message: `Could not launch ${app.name}.` });
          } else {
            resolve({ ok: true, message: `Launched ${app.name}.` });
          }
        });
      });
    }

    default:
      return { ok: false, message: 'Action requires no desktop launcher.' };
  }
}
