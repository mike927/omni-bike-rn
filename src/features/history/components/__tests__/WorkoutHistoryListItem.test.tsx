import { fireEvent, render } from '@testing-library/react-native';

import { formatHistoryDate } from '../../../../ui/formatters';
import type { PersistedTrainingSession } from '../../../../types/sessionPersistence';
import { WorkoutHistoryListItem } from '../WorkoutHistoryListItem';

function buildSession(overrides: Partial<PersistedTrainingSession>): PersistedTrainingSession {
  return {
    id: 'session',
    status: 'finished',
    startedAtMs: new Date(2021, 0, 1).getTime(), // Fri, Jan 1
    endedAtMs: null,
    elapsedSeconds: 3720, // 1h 2m
    totalDistanceMeters: 18400, // 18.4 km
    totalCaloriesKcal: 512,
    currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    savedBikeSnapshot: null,
    savedHrSnapshot: null,
    uploadState: null,
    createdAtMs: 0,
    updatedAtMs: 0,
    ...overrides,
  };
}

describe('WorkoutHistoryListItem', () => {
  it('renders the compact date and metrics line', async () => {
    const session = buildSession({});
    const { getByText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={jest.fn()} onDelete={jest.fn()} />,
    );

    expect(getByText(formatHistoryDate(session.startedAtMs))).toBeTruthy();
    expect(getByText('18.4 km · 1h 2m · 512 kcal')).toBeTruthy();
  });

  it('opens the summary when pressed', async () => {
    const session = buildSession({});
    const onPress = jest.fn();
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={onPress} onDelete={jest.fn()} />,
    );

    await fireEvent.press(getByLabelText(`Workout on ${formatHistoryDate(session.startedAtMs)}`));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('requests deletion on long press', async () => {
    const session = buildSession({});
    const onDelete = jest.fn();
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={jest.fn()} onDelete={onDelete} />,
    );

    await fireEvent(getByLabelText(`Workout on ${formatHistoryDate(session.startedAtMs)}`), 'longPress');

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  // The Delete button is always mounted behind the row, so it is reachable by VoiceOver/keyboard
  // without performing the (pointer-only) swipe. This asserts that reachability, not the drag —
  // the drag→open motion is covered by the pure gesture math (swipeableRowGesture) + on-device test.
  it('exposes a Delete action reachable without the swipe gesture (a11y) that deletes', async () => {
    const session = buildSession({});
    const onDelete = jest.fn();
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={jest.fn()} onDelete={onDelete} />,
    );

    await fireEvent.press(getByLabelText('Delete'));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('exposes an accessible delete action for assistive tech (not only long press)', async () => {
    const session = buildSession({});
    const onDelete = jest.fn();
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={jest.fn()} onDelete={onDelete} />,
    );

    const row = getByLabelText(`Workout on ${formatHistoryDate(session.startedAtMs)}`);
    expect(row.props.accessibilityActions).toEqual([{ name: 'delete', label: 'Delete workout' }]);

    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('ignores unrelated accessibility actions', async () => {
    const session = buildSession({});
    const onDelete = jest.fn();
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem session={session} uploadedProviderIds={[]} onPress={jest.fn()} onDelete={onDelete} />,
    );

    await fireEvent(getByLabelText(`Workout on ${formatHistoryDate(session.startedAtMs)}`), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });

    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe('WorkoutHistoryListItem insets', () => {
  it('insets its content by the shared row inset on both sides', async () => {
    const { noirLayout } = jest.requireActual('../../../../ui/theme');
    const { getByLabelText } = await render(
      <WorkoutHistoryListItem
        session={buildSession({})}
        uploadedProviderIds={[]}
        onPress={jest.fn()}
        onDelete={jest.fn()}
      />,
    );

    expect(getByLabelText(/^Workout on/)).toHaveStyle({ paddingHorizontal: noirLayout.rowInset });
  });
});
