import { deriveChartScale } from '../chartScale';

describe('deriveChartScale', () => {
  it('starts power, cadence and speed at zero on a fixed step', () => {
    expect(deriveChartScale('power', [248, 301])).toEqual({ min: 0, max: 320 });
    expect(deriveChartScale('power', [])).toEqual({ min: 0, max: 160 });
    expect(deriveChartScale('cadence', [92])).toEqual({ min: 0, max: 120 });
    expect(deriveChartScale('speed', [31.4])).toEqual({ min: 0, max: 40 });
  });

  it('floats the heart-rate axis around the readings so changes stay visible', () => {
    expect(deriveChartScale('heartRate', [150, 152, 160])).toEqual({ min: 140, max: 180 });
    expect(deriveChartScale('heartRate', [120, 175])).toEqual({ min: 110, max: 190 });
    expect(deriveChartScale('heartRate', [])).toEqual({ min: 60, max: 180 });
  });
});
