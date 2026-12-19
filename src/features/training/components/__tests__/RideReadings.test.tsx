import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { RideReadings } from '../RideReadings';

const reading = { key: 'heartRate', label: 'Heart rate', value: '151', unit: 'bpm' };

describe('RideReadings', () => {
  it('tells VoiceOver when the ride pauses or resumes, but not when the screen opens', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

    const { rerender } = await render(
      <RideReadings elapsedLabel="Elapsed" elapsed="00:10:00" paused={false} reading={reading} />,
    );
    expect(announce).not.toHaveBeenCalled();

    await rerender(<RideReadings elapsedLabel="Elapsed · Paused" elapsed="00:10:00" paused reading={reading} />);
    expect(announce).toHaveBeenLastCalledWith('Ride paused');

    await rerender(<RideReadings elapsedLabel="Elapsed" elapsed="00:10:01" paused={false} reading={reading} />);
    expect(announce).toHaveBeenLastCalledWith('Ride resumed');

    // Elapsed time ticking on its own is not announced.
    await rerender(<RideReadings elapsedLabel="Elapsed" elapsed="00:10:02" paused={false} reading={reading} />);
    expect(announce).toHaveBeenCalledTimes(2);
  });
});
