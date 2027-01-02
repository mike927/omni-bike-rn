import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ProviderSyncFeedback } from '../ProviderSyncFeedback';

describe('ProviderSyncFeedback', () => {
  test('tells VoiceOver the outcome when a sync ends', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});

    const { rerender } = await render(<ProviderSyncFeedback status={{ kind: 'idle' }} reserveSpace />);
    expect(announce).not.toHaveBeenCalled();

    await rerender(
      <ProviderSyncFeedback status={{ kind: 'success', source: 'apple-health', fieldCount: 2 }} reserveSpace />,
    );
    expect(announce).toHaveBeenCalledWith('Updated 2 fields from Apple Health.', { queue: true });
  });
});
