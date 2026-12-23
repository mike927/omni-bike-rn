import { render } from '@testing-library/react-native';

import { LiveMetricChart } from '../LiveMetricChart';
import type { FeaturedMetricView } from '../../screens/trainingDashboardViewModel';

const power: FeaturedMetricView = {
  metric: 'power',
  label: 'Power',
  value: '130',
  unit: 'W',
  emptyLabel: 'No power reading',
};

describe('LiveMetricChart', () => {
  it('plots isolated readings, including zero watts, as points without connecting them across gaps', async () => {
    const { container } = await render(<LiveMetricChart metric={power} samples={[120, null, 0, null, 130, null]} />);

    // eslint-disable-next-line testing-library/no-container -- The accessible reading omits the SVG plot geometry.
    const marks = container.queryAll((element) => ['RNSVGCircle', 'RNSVGPath'].includes(element.type));
    expect(marks.map(({ type }) => type)).toEqual(['RNSVGCircle', 'RNSVGCircle', 'RNSVGCircle']);
    const [first, zero, last] = marks;
    expect(zero?.props.cy).toBeGreaterThan(first?.props.cy);
    expect(zero?.props.cy).toBeGreaterThan(last?.props.cy);
  });

  it('labels the featured metric, its current reading and the time window', async () => {
    const { getByText } = await render(<LiveMetricChart metric={power} samples={[120, 130]} />);

    expect(getByText('Power')).toBeTruthy();
    expect(getByText('130')).toBeTruthy();
    expect(getByText('W')).toBeTruthy();
    expect(getByText('Last 60 sec')).toBeTruthy();
  });

  it('says why there is nothing to plot once the last minute holds only gaps', async () => {
    const heartRate: FeaturedMetricView = {
      metric: 'heartRate',
      label: 'Heart rate',
      value: '--',
      unit: 'bpm',
      emptyLabel: 'No heart rate signal',
    };
    const { getByText, rerender, queryByText } = await render(
      <LiveMetricChart metric={heartRate} samples={[null, null]} />,
    );
    expect(getByText('No heart rate signal')).toBeTruthy();

    await rerender(<LiveMetricChart metric={heartRate} samples={[null, 140]} />);
    expect(queryByText('No heart rate signal')).toBeNull();
  });
});
