import { deriveNearbyDeviceRow } from '../gearSetupViewModel';

describe('deriveNearbyDeviceRow', () => {
  test('locks every other row when a pairing is in flight', () => {
    const selected = deriveNearbyDeviceRow({
      isSelected: true,
      target: 'bike',
      step: 'awaiting_signal',
      validationError: null,
    });
    const other = deriveNearbyDeviceRow({
      isSelected: false,
      target: 'bike',
      step: 'awaiting_signal',
      validationError: null,
    });

    expect(selected).toMatchObject({ state: 'connecting', disabled: false });
    expect(other).toMatchObject({ state: 'idle', disabled: true });
  });

  test('explains the failure only on the selected row when validation fails', () => {
    const failure = { target: 'bike', step: 'error', validationError: 'missing_ftms_service' } as const;

    expect(deriveNearbyDeviceRow({ ...failure, isSelected: true })).toMatchObject({
      state: 'error',
      errorMessage: expect.stringContaining('Fitness Machine Service'),
      showsBroadcastHint: false,
    });
    expect(deriveNearbyDeviceRow({ ...failure, isSelected: false })).toMatchObject({
      state: 'idle',
      disabled: false,
      errorMessage: null,
    });
  });

  test('offers the broadcast hint when a heart-rate device sends no signal', () => {
    const row = { isSelected: true, target: 'hr', step: 'error' } as const;

    expect(deriveNearbyDeviceRow({ ...row, validationError: 'no_live_signal' }).showsBroadcastHint).toBe(true);
    expect(deriveNearbyDeviceRow({ ...row, validationError: 'connection_failed' }).showsBroadcastHint).toBe(false);
  });
});
