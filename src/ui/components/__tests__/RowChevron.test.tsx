import { render, screen } from '@testing-library/react-native';

import { RowChevron, rowChevronOpticalOffset } from '../RowChevron';

describe('RowChevron', () => {
  it('pulls the glyph right by its empty side bearing so the visible stroke ends at the row inset', async () => {
    await render(<RowChevron testID="chevron" />);
    expect(screen.getByTestId('chevron')).toHaveStyle({ marginRight: -rowChevronOpticalOffset(18) });
  });

  it('scales the offset with the glyph size', () => {
    expect(rowChevronOpticalOffset(18)).toBeCloseTo(5.625, 3);
    expect(rowChevronOpticalOffset(24)).toBeCloseTo(7.5, 3);
  });
});
