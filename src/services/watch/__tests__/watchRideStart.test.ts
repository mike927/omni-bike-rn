import { WatchConnectivity, type WatchRideReply } from 'watch-connectivity';
import { announceWatchRide, prepareWatchRide, waitForWatchRideOnReconnect } from '../watchRideStart';

jest.mock('watch-connectivity', () => ({
  isWatchConnectivityAvailable: true,
  WatchConnectivity: {
    activate: jest.fn().mockResolvedValue(undefined),
    requestRide: jest.fn(),
    controlRide: jest.fn().mockResolvedValue(undefined),
    addListener: jest.fn(),
  },
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  jest.mocked(WatchConnectivity.activate).mockResolvedValue(undefined);
  jest.mocked(WatchConnectivity.controlRide).mockResolvedValue(undefined);
  jest.mocked(WatchConnectivity.addListener).mockReturnValue({ remove: jest.fn() });
});

afterEach(() => {
  jest.useRealTimers();
});

it('waits for confirmation of fresh heart rate from the current attempt', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide);
  const remove = jest.fn();
  const listen = jest.mocked(WatchConnectivity.addListener);
  request.mockResolvedValueOnce({ status: 'ready' }).mockResolvedValueOnce({ status: 'collecting' });
  request.mockResolvedValueOnce({ status: 'confirmed', attemptId: 'current', bpm: 132 });
  listen.mockReturnValue({ remove });
  const preparation = prepareWatchRide('current', new AbortController().signal);

  await jest.advanceTimersByTimeAsync(0);
  const listener = listen.mock.calls[0]?.[1] as (proof: { attemptId: string }) => void;
  listener({ attemptId: 'old' });
  expect(request).toHaveBeenLastCalledWith('start', 'current', '');

  listener({ attemptId: 'current' });
  await expect(preparation).resolves.toMatchObject({ bpm: 132 });
  expect(request).toHaveBeenLastCalledWith('confirm', 'current', '');
  expect(remove).toHaveBeenCalled();
});

it('continues the same start after the rider opens OmniBike on an initially unreachable Watch', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide);
  const reportProgress = jest.fn();
  request
    .mockResolvedValueOnce({ status: 'unreachable' })
    .mockResolvedValueOnce({ status: 'ready' })
    .mockResolvedValueOnce({ status: 'collecting' })
    .mockResolvedValueOnce({ status: 'confirmed', attemptId: 'next-ride', bpm: 132 });
  const preparation = prepareWatchRide('next-ride', new AbortController().signal, reportProgress);
  const outcome = preparation.catch((error: unknown) => error);

  await jest.advanceTimersByTimeAsync(0);
  expect(request.mock.calls).toEqual([['check', 'next-ride', '']]);
  expect(reportProgress).toHaveBeenLastCalledWith('waiting-for-watch');

  await jest.advanceTimersByTimeAsync(1_000);
  expect(request.mock.calls).toEqual([
    ['check', 'next-ride', ''],
    ['check', 'next-ride', ''],
    ['start', 'next-ride', ''],
  ]);
  expect(reportProgress).toHaveBeenLastCalledWith('checking');
  const listen = jest.mocked(WatchConnectivity.addListener);
  const proofListener = listen.mock.calls.find(([event]) => event === 'onWatchRideProof')?.[1] as (proof: {
    attemptId: string;
  }) => void;
  proofListener({ attemptId: 'next-ride' });

  await expect(outcome).resolves.toMatchObject({ attemptId: 'next-ride', bpm: 132 });
});

it('stops issuing checks after the rider cancels while waiting for the Watch', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide).mockResolvedValue({ status: 'unreachable' });
  const controller = new AbortController();
  const outcome = prepareWatchRide('cancelled-ride', controller.signal).catch((error: unknown) => error);

  await jest.advanceTimersByTimeAsync(0);
  controller.abort();
  await jest.advanceTimersByTimeAsync(25_000);

  await expect(outcome).resolves.toMatchObject({ status: 'cancelled' });
  expect(request.mock.calls).toEqual([['check', 'cancelled-ride', '']]);
});

it('retries immediately when reachability returns just after the old 15-second deadline', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide).mockResolvedValue({ status: 'unreachable' });
  const listen = jest.mocked(WatchConnectivity.addListener);
  const outcome = prepareWatchRide('late-watch', new AbortController().signal).catch((error: unknown) => error);

  await jest.advanceTimersByTimeAsync(15_260);
  expect(request).not.toHaveBeenCalledWith('start', 'late-watch', '');
  request
    .mockResolvedValueOnce({ status: 'ready' })
    .mockResolvedValueOnce({ status: 'collecting' })
    .mockResolvedValueOnce({ status: 'confirmed', attemptId: 'late-watch', bpm: 132 });
  const reachability = listen.mock.calls.findLast(([event]) => event === 'onReachabilityChange');
  if (reachability) {
    (reachability[1] as (state: { reachable: boolean }) => void)({ reachable: true });
  }

  await jest.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenLastCalledWith('start', 'late-watch', '');
  const proof = listen.mock.calls.find(([event]) => event === 'onWatchRideProof');
  if (proof) {
    (proof[1] as (sample: { attemptId: string }) => void)({ attemptId: 'late-watch' });
  }
  await expect(outcome).resolves.toMatchObject({ attemptId: 'late-watch', bpm: 132 });
});

it('surfaces Health setup immediately when the Watch needs a decision', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide).mockResolvedValue({ status: 'permissions' });
  await expect(prepareWatchRide('needs-permission', new AbortController().signal)).rejects.toMatchObject({
    status: 'permissions',
  });
  expect(request.mock.calls).toEqual([['check', 'needs-permission', '']]);
});

it('ends the start check without arming a Watch that stays unreachable', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide).mockResolvedValue({ status: 'unreachable' });
  const outcome = prepareWatchRide('offline', new AbortController().signal).catch((error: unknown) => error);

  await jest.advanceTimersByTimeAsync(25_000);
  const callsAtDeadline = request.mock.calls.length;
  await jest.advanceTimersByTimeAsync(1_000);

  await expect(outcome).resolves.toMatchObject({ status: 'unreachable' });
  expect(request.mock.calls).toHaveLength(callsAtDeadline);
  expect(request).not.toHaveBeenCalledWith('start', 'offline', '');
});

it('lets the rider reconnect an existing session after the Watch becomes reachable', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide);
  const existingSession: WatchRideReply = { status: 'active', attemptId: 'running', rideId: 'ride', bpm: 132 };
  request.mockResolvedValueOnce({ status: 'unreachable' }).mockResolvedValueOnce(existingSession);
  const reportProgress = jest.fn();
  const outcome = waitForWatchRideOnReconnect(new AbortController().signal, reportProgress);

  await jest.advanceTimersByTimeAsync(0);
  expect(reportProgress).toHaveBeenLastCalledWith('waiting-for-watch');
  await jest.advanceTimersByTimeAsync(1_000);

  await expect(outcome).resolves.toEqual(existingSession);
  expect(reportProgress).toHaveBeenLastCalledWith('checking');
});

it('announces the current recorded duration on each retry, excluding time spent paused', async () => {
  const request = jest.mocked(WatchConnectivity.requestRide);
  request
    .mockResolvedValueOnce({ status: 'unreachable' })
    .mockResolvedValueOnce({ status: 'unreachable' })
    .mockResolvedValueOnce({ status: 'active', attemptId: 'running', rideId: 'ride' });
  let elapsedSeconds = 12;
  const prepared = { attemptId: 'running', bpm: 132, handoffDeadline: 5_000, commitDeadline: 3_000 };
  const handoff = announceWatchRide(prepared, 'ride', () => elapsedSeconds);

  await jest.advanceTimersByTimeAsync(250);
  elapsedSeconds = 13;
  await jest.advanceTimersByTimeAsync(250);
  await handoff;

  expect(request.mock.calls).toEqual([
    ['active', 'running', 'ride', 12_000],
    ['active', 'running', 'ride', 12_000],
    ['active', 'running', 'ride', 13_000],
  ]);
});
