import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { APP_VERSION, GITHUB_REPO } from '@/config';
import type { GithubRelease } from './types';

function compareVersions(a: string, b: string): number {
  const partsA = a.split(/[.-]/).map((part) => parseInt(part, 10) || 0);
  const partsB = b.split(/[.-]/).map((part) => parseInt(part, 10) || 0);
  const length = Math.max(partsA.length, partsB.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (partsA[index] ?? 0) - (partsB[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export async function getLatestRelease(): Promise<GithubRelease | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest?t=${Date.now()}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'mediamack-mobile',
        },
      },
    );
    if (!response.ok) return null;

    const release = (await response.json()) as {
      tag_name?: string;
      body?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name: string; size?: number; browser_download_url: string }>;
    };
    const apk = release.assets?.find((asset) => asset.name.toLowerCase().endsWith('.apk'));
    return {
      version: (release.tag_name ?? '').replace(/^v/, ''),
      notes: release.body ?? '',
      apkUrl: apk?.browser_download_url,
      apkSize: apk?.size,
      htmlUrl: release.html_url ?? '',
      publishedAt: release.published_at ?? '',
    };
  } catch {
    return null;
  }
}

export function isNewerVersion(version: string): boolean {
  return Boolean(version) && compareVersions(version, APP_VERSION) > 0;
}

export interface DownloadedApk {
  localUri: string;
  contentUri: string;
}

/** Downloads the signed APK into the app cache. Does not prompt to install it. */
export async function downloadApk(
  url: string,
  onProgress?: (fraction: number) => void,
  expectedSize?: number,
): Promise<DownloadedApk> {
  if (Platform.OS !== 'android') throw new Error('APK updates are only available on Android.');
  const cacheDirectory = FileSystem.cacheDirectory;
  if (!cacheDirectory) throw new Error('Storage is unavailable.');

  const localUri = `${cacheDirectory}mediamack-update.apk`;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const existing = await FileSystem.getInfoAsync(localUri);
    if (existing.exists) await FileSystem.deleteAsync(localUri, { idempotent: true });
    onProgress?.(0);

    const download = FileSystem.createDownloadResumable(
      url,
      localUri,
      {},
      ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        if (totalBytesExpectedToWrite > 0) {
          onProgress?.(totalBytesWritten / totalBytesExpectedToWrite);
        }
      },
    );
    const result = await download.downloadAsync();
    if (!result || result.status !== 200) throw new Error('The update could not be downloaded.');

    const info = await FileSystem.getInfoAsync(localUri);
    const downloadedSize = Number(info.exists ? info.size ?? 0 : 0);
    if (!expectedSize || downloadedSize === expectedSize) {
      const contentUri = await FileSystem.getContentUriAsync(result.uri);
      return { localUri: result.uri, contentUri };
    }

    await FileSystem.deleteAsync(localUri, { idempotent: true });
    if (attempt === 2) {
      throw new Error('The update download was incomplete. Check your connection and try again.');
    }
  }

  throw new Error('The update could not be downloaded.');
}

/**
 * Hands a downloaded APK to Android's package installer. The final confirmation is
 * Android-enforced for sideloaded apps and cannot be skipped.
 */
export async function installApk(apk: DownloadedApk): Promise<void> {
  if (Platform.OS !== 'android') throw new Error('APK updates are only available on Android.');
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: apk.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1 | 268435456, // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
  });
}

export async function downloadAndInstallApk(
  url: string,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const apk = await downloadApk(url, onProgress);
  await installApk(apk);
}
