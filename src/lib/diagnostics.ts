import { APP_VERSION } from '@/config';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';
import { mmkv } from './mmkv';
import { STORAGE_KEYS } from './storage';

interface StoredCrash {
  at: string;
  message: string;
  stack?: string;
  componentStack?: string;
}

const REPORT_FILE = 'mediamack-diagnostics.txt';

/**
 * Local-only diagnostics. Tokens, provider keys, prompts and private message
 * content are deliberately never included. Reports are shown/shared by the
 * user; nothing is uploaded automatically.
 */
function redact(value: unknown, max = 4000): string {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text
    .replace(/https?:\/\/[^\s)"']+:[^@\s)"']+@/gi, 'https://[redacted]@')
    .replace(/\b(sk-or-|sk-|AIza|hf_)[A-Za-z0-9_-]{8,}/g, '[redacted-key]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer [redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .slice(0, max);
}

export function saveLastCrash(error: Error, componentStack?: string | null): void {
  try {
    const payload: StoredCrash = {
      at: new Date().toISOString(),
      message: redact(error.message, 1000),
      stack: redact(error.stack, 4000),
      componentStack: redact(componentStack, 2000),
    };
    mmkv.set(STORAGE_KEYS.lastCrash, JSON.stringify(payload));
  } catch {
    // Diagnostics must never worsen a crash.
  }
}

export function getLastCrash(): StoredCrash | undefined {
  try {
    const raw = mmkv.getString(STORAGE_KEYS.lastCrash);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as StoredCrash;
    return value && typeof value === 'object' ? value : undefined;
  } catch {
    return undefined;
  }
}

export function buildDiagnosticsReport(): string {
  const crash = getLastCrash();
  const crashBlock = crash
    ? [
        `Time: ${crash.at}`,
        `Message: ${crash.message || 'unknown'}`,
        crash.stack ? `Stack:\n${crash.stack}` : '',
        crash.componentStack ? `Component stack:\n${crash.componentStack}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : 'No crash was recorded on this device.';

  return [
    'MEDIAMACK DIAGNOSTICS',
    `Generated: ${new Date().toISOString()}`,
    `App version: ${APP_VERSION}`,
    `Platform: ${Platform.OS} ${String(Platform.Version ?? '')}`,
    `Device: ${Device.manufacturer ?? 'unknown'} ${Device.modelName ?? 'unknown'}`,
    `Physical device: ${Device.isDevice ? 'yes' : 'no'}`,
    `OS version: ${Device.osVersion ?? 'unknown'}`,
    '',
    'LAST CRASH',
    crashBlock,
    '',
    'Privacy: tokens, provider keys, prompts and private message content are not included.',
  ].join('\n');
}

/** Writes a shareable local text report; never uploads it. */
export async function saveDiagnosticsReport(): Promise<string> {
  const directory = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!directory) throw new Error('No writable diagnostics directory is available.');
  const uri = `${directory}${REPORT_FILE}`;
  await FileSystem.writeAsStringAsync(uri, buildDiagnosticsReport(), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return uri;
}

export async function shareDiagnostics(): Promise<void> {
  await Share.share({
    title: 'Mediamack diagnostics',
    message: buildDiagnosticsReport(),
  });
}

export async function clearDiagnostics(): Promise<void> {
  mmkv.delete(STORAGE_KEYS.lastCrash);
  const directory = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!directory) return;
  try {
    await FileSystem.deleteAsync(`${directory}${REPORT_FILE}`, { idempotent: true });
  } catch {
    // The saved file is optional.
  }
}
