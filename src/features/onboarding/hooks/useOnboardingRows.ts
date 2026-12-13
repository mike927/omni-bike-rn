import { useAppleHealthConnection } from '../../integrations/hooks/useAppleHealthConnection';
import { hrSourceIdleReadiness } from '../../../services/hr/hrStatus';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';
import { useWatchRideLink } from '../../../services/watch/watchRideStart';
import { isAppleWatchAvailable } from '../../../services/watch/isAppleWatchAvailable';
import { useUserProfileStore } from '../../../store/userProfileStore';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { deriveProfileView } from '../../settings/screens/userProfileViewModel';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import {
  countReady,
  deriveOnboardingRow,
  deriveOnboardingRows,
  type OnboardingRowView,
} from '../screens/onboardingViewModel';

export interface OnboardingRowsSection {
  readonly title: string;
  readonly rows: readonly OnboardingRowView[];
}

export interface OnboardingRows {
  readonly sections: readonly OnboardingRowsSection[];
  readonly ready: number;
  readonly total: number;
  readonly watchSupported: boolean;
}

/** Live checklist rows: platform capabilities and device/profile state folded into row views. */
export function useOnboardingRows(): OnboardingRows {
  const watchSupported = isAppleWatchAvailable();
  const appleHealthSupported = isAppleHealthSupported();
  const { bikeConnected, hrConnected, watchAvailability } = useDeviceConnection();
  const { bikeReconnectState, hrReconnectState } = useAutoReconnect();
  const { savedBike, savedHrSource } = useSavedGear();
  const { effectivePrimary } = useWatchHrControls();
  const watchHealthAccess = useWatchRideLink((state) => state.access);
  const { isConnected: appleHealthConnected } = useAppleHealthConnection();
  const profile = useUserProfileStore((s) => s.profile);

  const inputs = {
    savedBikeName: savedBike?.name ?? null,
    bikeStatus: bleDeviceStatus({
      hasSavedDevice: savedBike !== null,
      connected: bikeConnected,
      reconnect: bikeReconnectState,
    }),
    effectiveHrSource: effectivePrimary,
    watchStatus: hrSourceIdleReadiness({
      source: 'watch',
      watchAvailability: watchAvailability ?? 'unavailable',
      watchHealthAccess,
      hrConnected,
    }),
    savedStrapName: savedHrSource?.name ?? null,
    strapStatus: bleDeviceStatus({
      hasSavedDevice: savedHrSource !== null,
      connected: hrConnected,
      reconnect: hrReconnectState,
    }),
    appleHealthConnected,
    profileAccuracy: deriveProfileView(profile, Date.now()).accuracy,
  };

  const sections = deriveOnboardingRows({ watchSupported, appleHealthSupported }).map((section) => ({
    title: section.title,
    rows: section.rows.map((id) => deriveOnboardingRow(id, inputs)),
  }));
  const { ready, total } = countReady(sections.flatMap((s) => s.rows));
  return { sections, ready, total, watchSupported };
}
