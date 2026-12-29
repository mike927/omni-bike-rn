import { renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReduceMotion } from '../useReduceMotion';

describe('useReduceMotion', () => {
  afterEach(() => jest.restoreAllMocks());

  test('keeps the existing motion default outside the demo when the setting cannot be read', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValueOnce(new Error('Unavailable'));
    const { result } = await renderHook(() => useReduceMotion());
    expect(result.current).toBe(false);
  });
});
