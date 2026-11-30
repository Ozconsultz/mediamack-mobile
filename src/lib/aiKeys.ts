import * as SecureStore from 'expo-secure-store';

export type AiProviderId = 'pollinations' | 'openrouter' | 'gemini' | 'huggingface';

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  description: string;
  model: string;
  keyUrl?: string;
  keyInstructions: string[];
  keyLabel?: string;
}

/** Provider catalog used by Settings and the composer gating logic. */
export const AI_PROVIDERS: Record<AiProviderId, AiProviderMeta> = {
  pollinations: {
    id: 'pollinations',
    label: 'Free / Pollinations',
    shortLabel: 'Free',
    description: 'No key needed. Best-effort public service; prompts may be cached.',
    model: 'openai-fast',
    keyInstructions: [
      'No account or API key is required.',
      'Use sparingly: the free service is best effort and may rate-limit requests.',
    ],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter (your key)',
    shortLabel: 'OpenRouter',
    description: 'One key gives access to many models. Free models have daily limits.',
    model: 'openrouter/free',
    keyUrl: 'https://openrouter.ai/keys',
    keyLabel: 'OpenRouter API key',
    keyInstructions: [
      'Create an account and an API key at openrouter.ai/keys.',
      'Choose a free model in your OpenRouter account if you do not want paid usage.',
      'Free-model limits depend on your account and credits; check your OpenRouter dashboard.',
      'Paste your own key below. It is stored only on this device.',
    ],
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini (your key)',
    shortLabel: 'Gemini',
    description: 'Google Gemini API. Free quota belongs to your own project.',
    model: 'gemini-2.5-flash-lite',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyLabel: 'Gemini API key',
    keyInstructions: [
      'Create an API key in Google AI Studio at aistudio.google.com/apikey.',
      'Enable the Gemini API for the Google Cloud project that owns the key.',
      'Free limits are per project, so do not share one key with many users.',
      'Paste your own key below. It is stored only on this device.',
    ],
  },
  huggingface: {
    id: 'huggingface',
    label: 'Hugging Face (your token)',
    shortLabel: 'Hugging Face',
    description: 'Open-model router. Free accounts have no included monthly credits.',
    model: 'deepseek-ai/DeepSeek-V4.1-Flash:fastest',
    keyUrl: 'https://huggingface.co/settings/tokens',
    keyLabel: 'Hugging Face access token',
    keyInstructions: [
      'Create an access token at huggingface.co/settings/tokens.',
      'Free accounts have no included Inference Providers credits; add credits or PRO if the router asks you to.',
      'Paste your own token below. It is stored only on this device.',
    ],
  },
};

export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProviderId[];
const KEY_PREFIX = 'mediamack.aiKey.';

export function isAiProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AI_PROVIDERS, value);
}

export function aiProviderRequiresKey(provider: AiProviderId): boolean {
  return provider !== 'pollinations';
}

function secureKey(provider: AiProviderId): string {
  return `${KEY_PREFIX}${provider}`;
}

/** Keys live in Android Keystore / Keychain, never MMKV, logs or crash reports. */
export async function saveAiKey(provider: AiProviderId, value: string): Promise<void> {
  if (!aiProviderRequiresKey(provider)) return;
  const key = value.trim();
  if (!key) throw new Error('Paste a key before saving.');
  await SecureStore.setItemAsync(secureKey(provider), key);
}

export async function getAiKey(provider: AiProviderId): Promise<string | undefined> {
  if (!aiProviderRequiresKey(provider)) return undefined;
  const value = await SecureStore.getItemAsync(secureKey(provider));
  return value?.trim() || undefined;
}

export async function clearAiKey(provider: AiProviderId): Promise<void> {
  if (!aiProviderRequiresKey(provider)) return;
  await SecureStore.deleteItemAsync(secureKey(provider));
}

export async function hasAiKey(provider: AiProviderId): Promise<boolean> {
  if (!aiProviderRequiresKey(provider)) return true;
  return Boolean(await getAiKey(provider));
}

/** Removes every BYOK secret. Safe to call from local-data reset flows. */
export async function clearAllAiKeys(): Promise<void> {
  await Promise.all(
    AI_PROVIDER_IDS.filter(aiProviderRequiresKey).map((provider) => clearAiKey(provider)),
  );
}
