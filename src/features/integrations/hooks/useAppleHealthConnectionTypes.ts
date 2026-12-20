import type { AppleHealthIntegration } from '../../../services/health/appleHealthWriteAccess';

export interface AppleHealthConnectResult {
  success: boolean;
  errorMessage?: string;
  /** Set when connecting worked but a core write type is still denied in Health. */
  recoveryMessage?: string;
}

export interface UseAppleHealthConnectionResult {
  isConnected: boolean;
  isLoading: boolean;
  integration: AppleHealthIntegration;
  /** Asks for access (again) and marks Apple Health connected; also the fix for missing access. */
  connect: () => Promise<AppleHealthConnectResult>;
  disconnect: () => Promise<{ success: boolean; errorMessage?: string }>;
}
