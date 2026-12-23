import type { FeaturedMetric } from '../../types/training';

export interface ChartScale {
  readonly min: number;
  readonly max: number;
}

// Power, cadence and speed read against zero: how hard, how fast. The grid step
// keeps the axis on round numbers, and the floor keeps a quiet start from
// filling the card with noise.
const ZERO_BASED: Record<Exclude<FeaturedMetric, 'heartRate'>, { step: number; floor: number }> = {
  power: { step: 80, floor: 160 },
  cadence: { step: 30, floor: 120 },
  speed: { step: 10, floor: 40 },
};

// Heart rate lives in a narrow band far from zero, so a zero-based axis would
// flatten every change. The axis floats around the readings instead.
const HR_STEP = 10;
const HR_PAD = 10;
const HR_MIN_SPAN = 40;
const HR_DEFAULT = { min: 60, max: 180 };

export function deriveChartScale(metric: FeaturedMetric, values: readonly number[]): ChartScale {
  if (metric === 'heartRate') {
    if (values.length === 0) {
      return HR_DEFAULT;
    }
    const min = Math.floor((Math.min(...values) - HR_PAD) / HR_STEP) * HR_STEP;
    const max = Math.ceil((Math.max(...values) + HR_PAD) / HR_STEP) * HR_STEP;
    return { min, max: Math.max(max, min + HR_MIN_SPAN) };
  }

  const { step, floor } = ZERO_BASED[metric];
  return {
    min: 0,
    max: Math.max(floor, Math.ceil(Math.max(0, ...values) / step) * step),
  };
}
