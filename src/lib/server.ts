import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';

const PLUGIN_NAMESPACE = 'mediamack/v1';
const BRIDGE_NAMESPACE = 'gistwheel-bridge/v1';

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
  /** The companion plugin exposes an authenticated account-scoped push test. */
  pushTest: boolean;
  /** Optional writing assist can be disabled by remote config. */
  aiAssist: boolean;
  /** Cross-site member search requires the private bridge endpoint. */
  memberSearch: boolean;
  /** Remote configuration returned by the companion plugin. */
  config?: RemoteAppConfig;
  /** Public capability summary returned by the private Gistwheel bridge. */
  bridge?: BridgeAppConfig;
}

export interface RemoteProviderConfig {
  enabled?: boolean;
  clientId?: string;
  url?: string;
}

export interface RemoteCategory {
  /** Numeric WP term IDs and case-sensitive schema keys are both valid. */
  id: number | string;
  name?: string;
  slug?: string;
  count?: number;
}

export interface PushDiagnosticsSummary {
  pluginVersion?: string;
  events?: Record<string, number>;
  expo?: {
    batchesAttempted?: number;
    batchesAccepted?: number;
    batchesRejected?: number;
    messagesAccepted?: number;
    messagesRejected?: number;
    ticketsWithReceiptId?: number;
    ticketsMissingReceiptId?: number;
    receiptSchedulesAttempted?: number;
    receiptSchedulesFailed?: number;
  };
  lastExpo?: {
    status?: number;
    code?: string;
  };
  receipts?: {
    batchesAttempted?: number;
    handedOff?: number;
    rejected?: number;
    pending?: number;
    invalidTokensRemoved?: number;
  };
  lastReceipt?: {
    status?: number;
    code?: string;
  };
  receiptChecks?: {
    wpCronDisabled?: boolean;
    nextScheduledAt?: string;
  };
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
    push?: boolean;
    pushTest?: boolean;
    aiAssist?: boolean;
    memberSearch?: boolean;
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
  /** Case-sensitive review schema categories from the companion plugin. */
  schemaCategories?: RemoteCategory[];
  /** First eight schema categories, matching the website homepage cards. */
  schemaCards?: RemoteCategory[];
  diagnostics?: {
    summary?: PushDiagnosticsSummary;
  };
  [key: string]: unknown;
}

/** Public config from the private bridge. It contains no secrets or user data. */
export interface BridgeAppConfig {
  version?: string;
  features?: {
    memberSearch?: boolean;
    conversationCreate?: boolean;
    readReceipts?: boolean;
    opaqueIdentity?: boolean;
    [key: string]: boolean | undefined;
  };
  push?: {
    relayReady?: boolean;
    mediamackConfigured?: boolean;
    diagnostics?: {
      summary?: {
        push?: {
          messageContextMissing?: number;
          messageRecipientsEmpty?: number;
          relayAttempts?: number;
          relayAccepted?: number;
          relayRejected?: number;
          recipientsSeen?: number;
          recipientsMapped?: number;
          recipientsUnmapped?: number;
        };
        lastRelay?: {
          status?: number;
          code?: string;
        };
      };
    };
  };
  [key: string]: unknown;
}

export type ServerDetectionStatus = 'detecting' | 'detected' | 'failed';

export interface ServerDetection {
  capabilities: ServerCapabilities;
  status: Exclude<ServerDetectionStatus, 'detecting'>;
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
  pushTest: false,
  aiAssist: false,
  memberSearch: false,
};

/** Reads the public REST index to discover which optional features the site supports. */
export async function detectServerCapabilities(): Promise<ServerDetection> {
  try {
    const root = await requestData<WpApiRoot>({ path: '/', timeoutMs: 15000 });
    const namespaces = root.namespaces ?? [];
    const plugin = namespaces.includes(PLUGIN_NAMESPACE) || Boolean(root.routes?.[`/${PLUGIN_NAMESPACE}/config`]);
    const applicationPasswords = Boolean(
      root.authentication?.application_passwords ?? root.authentication?.['application-passwords'],
    );

    // Fetch both public configs in parallel. The bridge lives on another
    // WordPress site, and neither call needs an app token.
    const [config, bridge] = await Promise.all([
      plugin
        ? requestData<RemoteAppConfig>({ path: '/mediamack/v1/config', timeoutMs: 15000 }).catch(
            () => undefined,
          )
        : Promise.resolve(undefined),
      requestData<BridgeAppConfig>({
        path: `/${BRIDGE_NAMESPACE}/config`,
        baseUrl: GISTWHEEL_API_ROOT,
        timeoutMs: 15000,
      }).catch(() => undefined),
    ]);

    const bridgeMessaging =
      bridge?.features?.memberSearch === true && bridge?.features?.conversationCreate === true;

    return {
      status: 'detected',
      capabilities: {
        plugin,
        applicationPasswords,
        tokenAuth: plugin,
        registration: plugin,
        pluginUploads: plugin,
        // Old servers keep the v1.4.9 behaviour; a server can opt out with an
        // explicit false flag without forcing an APK release.
        push: plugin && config?.features?.push !== false,
        // Only a companion plugin that explicitly advertises the endpoint may
        // show the test button; older servers return 404.
        pushTest: Boolean(config?.features?.pushTest),
        aiAssist: plugin && config?.features?.aiAssist !== false,
        // Both plugins must advertise cross-site messaging. This keeps the new
        // message button hidden until bridge 0.5.0 is actually deployed.
        memberSearch: plugin && config?.features?.memberSearch !== false && bridgeMessaging,
        config,
        bridge,
      },
    };
  } catch {
    // Callers keep their last successful capabilities and render a retryable
    // state. This fallback must never be mistaken for a detected plugin-free site.
    return { status: 'failed', capabilities: FALLBACK };
  }
}
