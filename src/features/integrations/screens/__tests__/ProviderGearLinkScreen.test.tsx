import { fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { ProviderGearLinkScreen } from '../ProviderGearLinkScreen';
import type { LinkedProviderGear } from '../../../../types/providerGear';
import type { UseProviderBikeLinkingResult } from '../../hooks/useProviderBikeLinking';

const LINK: LinkedProviderGear = {
  providerId: 'strava',
  localGearId: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E',
  localGearType: 'bike',
  providerGearId: 'b12345678',
  providerGearName: 'Wahoo Kickr Bike',
  providerGearType: 'bike',
  stale: false,
  lastSyncedAtMs: 1766480000000,
};

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: mockPush }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

const mockUseLinking = jest.fn();
jest.mock('../../hooks/useProviderBikeLinking', () => ({
  useProviderBikeLinking: (...args: unknown[]) => mockUseLinking(...args),
}));

const mockUseSavedGear = jest.fn();
jest.mock('../../../gear/hooks/useSavedGear', () => ({
  useSavedGear: (...args: unknown[]) => mockUseSavedGear(...args),
}));

function makeLinkingResult(overrides: Partial<UseProviderBikeLinkingResult> = {}): UseProviderBikeLinkingResult {
  return {
    currentLink: null,
    availableGear: [],
    selectedGearId: null,
    potentialMatches: [],
    status: 'not_linked',
    isLoading: false,
    isSaving: false,
    needsReconnect: false,
    errorMessage: null,
    selectGear: jest.fn(),
    confirmSelection: jest.fn(),
    clearLink: jest.fn(),
    openProviderGearManagement: jest.fn(),
    ...overrides,
  };
}

describe('ProviderGearLinkScreen', () => {
  it('renders available provider bikes and a Link Bike action', async () => {
    mockUseSavedGear.mockReturnValue({ savedBike: { id: 'b1', name: 'Wahoo KICKR Bike', type: 'bike' } });
    const gear = {
      providerId: 'strava',
      gearType: 'bike' as const,
      id: 'g1',
      name: 'Wahoo Kickr Bike',
      isPrimary: true,
    };
    mockUseLinking.mockReturnValue(
      makeLinkingResult({
        availableGear: [gear],
        selectedGearId: 'g1',
        potentialMatches: [gear],
      }),
    );

    const { getByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    expect(getByText('Wahoo Kickr Bike')).toBeTruthy();
    expect(getByText('Link Bike')).toBeTruthy();
  });

  it('shows the load error below the bikes when a refresh failed', async () => {
    mockUseSavedGear.mockReturnValue({
      savedBike: { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Zipro Rave', type: 'bike' },
    });
    const gear = {
      providerId: 'strava',
      gearType: 'bike' as const,
      id: 'b12345678',
      name: 'Canyon Aeroad',
      isPrimary: true,
    };
    mockUseLinking.mockReturnValue(
      makeLinkingResult({
        availableGear: [gear],
        errorMessage: 'Could not load your latest bikes. Open this screen again to retry.',
      }),
    );

    const { getAllByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    const cards = getAllByText(/^(Unable to Load Provider Bikes|Canyon Aeroad)$/);

    expect(cards.map((card) => card.props.children)).toEqual(['Canyon Aeroad', 'Unable to Load Provider Bikes']);
  });

  it('shows the bike-required state when no bike is saved', async () => {
    mockUseSavedGear.mockReturnValue({ savedBike: null });
    mockUseLinking.mockReturnValue(makeLinkingResult());

    const { getByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    expect(getByText('Save a bike in Omni Bike before linking provider gear.')).toBeTruthy();
  });

  it('tells the rider and stays on the screen when the link was not saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockUseSavedGear.mockReturnValue({
      savedBike: { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Wahoo KICKR Bike', type: 'bike' },
    });
    mockUseLinking.mockReturnValue(
      makeLinkingResult({ selectedGearId: 'b12345678', confirmSelection: jest.fn().mockResolvedValue(false) }),
    );

    const { getByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    await fireEvent.press(getByText('Link Bike'));

    expect(alert).toHaveBeenCalledWith('Link Failed', 'Could not save the provider bike link. Please try again.');
    expect(mockReplace).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('tells the rider and stays on the screen when the link was not removed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockUseSavedGear.mockReturnValue({
      savedBike: { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Wahoo KICKR Bike', type: 'bike' },
    });
    mockUseLinking.mockReturnValue(
      makeLinkingResult({
        currentLink: LINK,
        clearLink: jest.fn().mockResolvedValue(false),
      }),
    );

    const { getByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    await fireEvent.press(getByText('Unlink'));

    expect(alert).toHaveBeenCalledWith('Unlink Failed', 'Could not remove the provider bike link. Please try again.');
    expect(mockReplace).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('keeps Unlink in place of the action bar when a linked bike needs a reconnect', async () => {
    const clearLink = jest.fn().mockResolvedValue(true);
    mockUseSavedGear.mockReturnValue({ savedBike: { id: LINK.localGearId, name: 'Wahoo KICKR Bike', type: 'bike' } });
    mockUseLinking.mockReturnValue(
      makeLinkingResult({ currentLink: LINK, status: 'linked', needsReconnect: true, clearLink }),
    );

    const { getByText, queryByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
    expect(getByText('Reconnect Required')).toBeTruthy();
    expect(queryByText('Link Bike')).toBeNull();
    expect(queryByText('Skip for Now')).toBeNull();
    await fireEvent.press(getByText('Unlink'));

    expect(clearLink).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/settings');
  });

  it.each(['Open Strava Gear', "Don't see your bike? Open Strava Gear"])(
    'tells the rider that Strava did not open and keeps the no-bikes card when "%s" fails',
    async (label) => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      mockUseSavedGear.mockReturnValue({
        savedBike: { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Wahoo KICKR Bike', type: 'bike' },
      });
      mockUseLinking.mockReturnValue(
        makeLinkingResult({
          status: 'no_provider_gear',
          openProviderGearManagement: jest.fn().mockResolvedValue(false),
        }),
      );

      const { getByText, queryByText } = await render(<ProviderGearLinkScreen providerId="strava" />);
      await fireEvent.press(getByText(label));

      expect(alert).toHaveBeenCalledWith('Open Failed', 'Could not open Strava Gear. Please try again.');
      expect(getByText('No Provider Bikes Found')).toBeTruthy();
      expect(queryByText('Unable to Load Provider Bikes')).toBeNull();
      alert.mockRestore();
    },
  );
});
