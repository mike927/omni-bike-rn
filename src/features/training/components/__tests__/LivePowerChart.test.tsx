import { render } from '@testing-library/react-native';

import { LivePowerChart } from '../LivePowerChart';

describe('LivePowerChart', () => {
  it('plots isolated readings, including zero watts, as points without connecting them across gaps', async () => {
    const { container } = await render(
      <LivePowerChart power={{ value: '130', unit: 'W' }} samples={[120, null, 0, null, 130, null]} />,
    );

    // eslint-disable-next-line testing-library/no-container -- The accessible reading omits the SVG plot geometry.
    const marks = container.queryAll((element) => ['RNSVGCircle', 'RNSVGPath'].includes(element.type));
    expect(marks.map(({ type }) => type)).toEqual(['RNSVGCircle', 'RNSVGCircle', 'RNSVGCircle']);
    const [first, zero, last] = marks;
    expect(zero?.props.cy).toBeGreaterThan(first?.props.cy);
    expect(zero?.props.cy).toBeGreaterThan(last?.props.cy);
  });
});
