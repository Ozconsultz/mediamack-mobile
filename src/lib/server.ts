import { requestData } from './http';

const PLUGIN_NAMESPACE = 'mediamack/v1';

export interface ServerCapabilities {
  /** The optional Mediamack Mobile plugin is active. */
  plugin: boolean;
  /** WordPress Application Passwords are enabled (built into core). */
  applicationPasswords: boolean;
  /** In-app login uses the plugin's token endpoints. */
  tokenAuth: boolean;
  /** In-app registration is only available through the plugin. */
  registration: boolean;
  /** Media uploads are granted by the plugin (or by a user's own WP role). */
  pluginUploads: boolean;
  /** Device token registration and send-on-publish require the plugin. */
  push: boolean;
  /** Remote configuration returned by the companion plugin. */
  config?: RemoteAppConfig;
}

export interface RemoteProviderConfig {
  enabled?: boolean;
  clientId?: string;
  url?: string;
}

export interface RemoteCategory {
  id: number;
  name?: string;
  slug?: string;
  count?: number;
}

export interface RemoteAppConfig {
  features?: {
    otp?: boolean;
    google?: boolean;
    linkedin?: boolean;
    passkey?: boolean;
    telegram?: boolean;
    bridge?: boolean;
    messages?: boolean;
    reviews?: boolean;
    articles?: boolean;
    [key: string]: boolean | undefined;
  };
  auth?: {
    google?: RemoteProviderConfig;
    linkedin?: RemoteProviderConfig;
    otp?: RemoteProviderConfig;
    passkey?: RemoteProviderConfig;
    telegram?: RemoteProviderConfig;
    [key: string]: RemoteProviderConfig | undefined;
  };
  ads?: {
    enabled?: boolean;
    appId?: string;
    bannerId?: string;
    nativeId?: string;
    interstitialId?: string;
    [key: string]: boolean | string | undefined;
  };
  categories?: RemoteCategory[];
  [key: string]: unknown;
}

interface WpApiRoot {
  namespaces?: string[];
  authentication?: {
    /** Older WordPress versions/core builds used an underscore. */
    application_passwords?: {
      endpoints?: Record<string, unknown>;
      [key: string]: unknown;
    };
    /** Current WordPress exposes this key with a hyphen. */
    'application-passwords'?: {
      endpoints?: Record<string, unknown>;
      [key: string]: unknown;
    };
  };
  routes?: Record<string, unknown>;
}

const FALLBACK: ServerCapabilities = {
  plugin: false,
  applicationPasswords: false,
  tokenAuth: false,
  registration: false,
  pluginUploads: false,
  push: false,
};

/** Reads the public REST index to discover which optional features the site supports. */
export async function detectServerCapabilities(): Promise<ServerCapabilities> {
  try {
    const root = await requestData<WpApiRoot>({ path: '/', timeoutMs: 15000 });
    const namespaces = root.namespaces ?? [];
    const plugin = namespaces.includes(PLUGIN_NAMESPACE) || Boolean(root.routes?.[`/${PLUGIN_NAMESPACE}/config`]);
    const applicationPasswords = Boolean(
      root.authentication?.application_passwords ?? root.authentication?.['application-passwords'],
    );

    let config: RemoteAppConfig | undefined;
    if (plugin) {
      try {
        config = await requestData<RemoteAppConfig>({ path: '/mediamack/v1/config', timeoutMs: 15000 });
      } catch {
        config = undefined;
      }
    }

    return {
      plugin,
      applicationPasswords,
      tokenAuth: plugin,
      registration: plugin,
      pluginUploads: plugin,
      push: plugin,
      config,
    };
  } catch {
    return FALLBACK;
  }
}
