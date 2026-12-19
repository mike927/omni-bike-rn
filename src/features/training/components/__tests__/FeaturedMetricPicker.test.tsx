import { fireEvent, render } from '@testing-library/react-native';

import { FeaturedMetricPicker, lensOffsetAt, segmentAt, trackPosition } from '../FeaturedMetricPicker';

describe('FeaturedMetricPicker', () => {
  it('offers the four live metrics as tabs, with the featured one selected', async () => {
    const { getAllByRole } = await render(
      <FeaturedMetricPicker value="cadence" onSelect={jest.fn()} reduceMotion={false} />,
    );

    const tabs = getAllByRole('tab');
    expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(['Power', 'Heart rate', 'Cadence', 'Speed']);
    expect(tabs.map((tab) => tab.props.accessibilityState?.selected)).toEqual([false, false, true, false]);
  });

  it('features a metric on a tap, without the press-and-hold gesture', async () => {
    const onSelect = jest.fn();
    const { getByRole } = await render(<FeaturedMetricPicker value="power" onSelect={onSelect} reduceMotion />);

    await fireEvent.press(getByRole('tab', { name: 'Heart rate' }));

    expect(onSelect).toHaveBeenCalledWith('heartRate');
  });
});

describe('scrubbing geometry', () => {
  // A 320 pt track holds four 80 pt segments; the lens's left edge moves from 0 to 240.
  it('keeps the lens under the finger and inside the track', () => {
    expect(lensOffsetAt(200, 80, 4)).toBe(160);
    expect(lensOffsetAt(-50, 80, 4)).toBe(0);
    expect(lensOffsetAt(400, 80, 4)).toBe(240);
  });

  it('measures the finger from the start of the track, mirrored in right-to-left layouts', () => {
    // Track drawn from x = 30 to x = 350 in the window.
    expect(trackPosition(30, 30, 320, false)).toBe(0);
    expect(trackPosition(130, 30, 320, false)).toBe(100);
    expect(trackPosition(130, 30, 320, true)).toBe(220);
  });

  it('picks the segment the lens mostly covers', () => {
    expect(segmentAt(0, 80, 4)).toBe(0);
    expect(segmentAt(39, 80, 4)).toBe(0);
    expect(segmentAt(41, 80, 4)).toBe(1);
    expect(segmentAt(240, 80, 4)).toBe(3);
  });
});
