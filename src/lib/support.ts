import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';

/** Error report categories accepted by the bridge support endpoint. */
export type ErrorReportCategory = 'bug' | 'crash' | 'feature' | 'content' | 'other';

export const ERROR_REPORT_CATEGORIES: ErrorReportCategory[] = [
  'bug',
  'crash',
  'feature',
  'content',
  'other',
];

export interface ErrorReportInput {
  category: ErrorReportCategory;
  message: string;
  steps?: string;
  appVersion?: string;
  platform?: string;
  diagnostics?: string;
}

export interface ErrorReportResult {
  ok: boolean;
  sent: boolean;
}

/**
 * Submits a privacy-safe error report. Only sanitized free-text fields and
 * app metadata cross the boundary; the bridge forwards a mail to the support
 * inbox (`admin@gistwheel.com`).
 */
export async function submitErrorReport(input: ErrorReportInput): Promise<ErrorReportResult> {
  const result = await requestData<{
    ok?: boolean;
    sent?: boolean;
  }>({
    path: '/gistwheel-bridge/v1/support/error-reports',
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    method: 'POST',
    auth: true,
    body: {
      category: input.category,
      message: input.message.trim(),
      steps: input.steps?.trim() || undefined,
      app_version: input.appVersion?.trim() || undefined,
      platform: input.platform?.trim() || undefined,
      diagnostics: input.diagnostics?.trim() || undefined,
    },
  });

  return {
    ok: Boolean(result?.ok),
    sent: Boolean(result?.sent),
  };
}
