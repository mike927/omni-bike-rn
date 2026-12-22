import Combine
import Foundation
import HealthKit
import WatchConnectivity
import WatchKit

enum WCFileLog {
    static let url: URL = {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
        let u = dir.appendingPathComponent("wc.log")
        let timestamp = ISO8601DateFormatter()
        timestamp.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        try? "=== Watch WC log started \(timestamp.string(from: Date())) ===\n".write(to: u, atomically: false, encoding: .utf8)
        return u
    }()
    private static let formatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss.SSS"
        return f
    }()
    // Serialize appends: wcLog is called from HealthKit and WatchConnectivity delegate
    // queues concurrently, and opening/seeking/closing a FileHandle from multiple threads
    // at once can interleave lines or throw inside FileHandle.
    private static let queue = DispatchQueue(label: "com.omnibike.wclog.watch")
    static func write(_ line: String) {
        let ts = formatter.string(from: Date())
        let entry = "[\(ts)] \(line)\n"
        queue.async {
            if let data = entry.data(using: .utf8) {
                if let handle = try? FileHandle(forWritingTo: url) {
                    handle.seekToEndOfFile()
                    handle.write(data)
                    try? handle.close()
                } else {
                    try? entry.write(to: url, atomically: false, encoding: .utf8)
                }
            }
        }
    }
}

func wcLog(_ message: String) {
    NSLog("%@", message)
    WCFileLog.write(message)
}

enum WatchSessionStatePayload {
    static let started = "started"
    static let ended = "ended"
    static let failed = "failed"
}

// Wire keys for the iPhone -> Watch command payload; matches `PayloadKey` in the iPhone
// module. The command verbs themselves live in `WatchLifecycleCommand`.
fileprivate enum WatchCommandPayload {
    static let command = "cmd"
    static let sentAtMs = "sentAtMs"
}

// A ride-control action the wearer requests FROM the wrist. The Watch does not act on
// its own HKWorkoutSession here — it forwards the intent to the iPhone (the ride owner),
// which runs the same action a phone tap would and then drives the Watch session via the
// existing iPhone→Watch command path. Raw values match the iPhone module's `watchControl`.
enum WatchControlAction: String {
    case pause
    case resume
    case end
}

// Wire key for the watch→iPhone control message; matches `PayloadKey.watchControl`
// in the iPhone module.
fileprivate enum WatchControlPayload {
    static let key = "watchControl"
}

// How a Watch-to-phone message travels. Every message kind declares one class at its
// call site instead of choosing transports ad hoc.
enum PhoneDelivery {
    // Immediate only; dropped while the phone is unreachable. For status the phone can
    // pull again (access, app state, start proof).
    case live
    // Immediate when reachable, plus the latest-value application context so the newest
    // copy still arrives later (HR samples, session state).
    case liveAndLatest
    // Immediate when reachable, otherwise queued FIFO for the phone's next wake (wrist
    // ride controls).
    case liveOrQueued
}

enum PhoneSendOutcome {
    case notActivated
    case sentLive
    // Not delivered live: queued, left to the latest-value context, or dropped (`.live`).
    case notLive
}

enum WatchDisplayState: Equatable {
    case idle
    case inProgress
    case paused
}

// The Watch is a pure HR source. It never authors a persisted HKWorkout:
// `finishWorkout` is never called, and on session end we call `discardWorkout`
// to drop any in-progress builder data.
//
// HKLiveWorkoutBuilder is used strictly as a sample-delivery pipe — it is the
// only path that continues delivering HR samples while the Watch display is
// dimmed during an active HKWorkoutSession. HKAnchoredObjectQuery was tried
// earlier but its updateHandler is throttled in dimmed state, which froze the
// iPhone HR widget mid-ride. The dataSource is scoped to heart-rate only so no
// energy / distance stats can be accidentally authored even if a future code
// change were to call `finishWorkout`. The iPhone remains the sole author of
// HKWorkouts via the post-session Apple Health export.
//
// Concurrency: all mutable state (session, builder, the timers, lastHrSendAt,
// latestActiveKcal, pendingSessionStatePayload, the @Published props) lives in a
// single isolation domain — the main actor. The watch target builds with
// `SWIFT_DEFAULT_ACTOR_ISOLATION = MainActor`, so this type (and its delegate
// conformances) is main-actor-isolated without an explicit annotation. HealthKit and
// WatchConnectivity, however, deliver their delegate callbacks and completion handlers
// on arbitrary background queues, and in Swift 5 mode that isolation is not enforced at
// those boundaries — so every one hops onto the main actor (via `DispatchQueue.main.async`)
// before touching this state. That hop is what actually serializes access. (An explicit
// `@MainActor` here would be redundant with the build setting and only surfaces
// false-positive Sendable warnings from the HealthKit/Timer closures.)
final class WorkoutManager: NSObject, ObservableObject {
    static let shared = WorkoutManager()

    // ── Published state ────────────────────────────────────────────────────────
    @Published var heartRate: Int = 0
    @Published var displayState: WatchDisplayState = .idle
    // Whole-second elapsed time for the current session, excluding paused time (read
    // from the builder). Drives the wrist timer; reset to 0 on teardown.
    @Published var elapsedSeconds: Int = 0
    // When the most recent HR sample landed. nil before the first sample of a session;
    // lets the UI show "Connecting…" (none yet) vs "No signal" (had one, now stale).
    @Published private(set) var lastHrAt: Date?
    @Published private(set) var access = WatchAccessState()
    @Published private(set) var isCheckingRide = false
    @Published private(set) var canStopWatchMeasuring = false

    // ── Private state ──────────────────────────────────────────────────────────
    private let healthStore = HKHealthStore()
    private var isForeground = false
    private var recoveringSession = true
    private var admission = WatchRideAdmission()
    private var probeRetry = WatchProbeRetry()
    private var collectionReady = false
    private var collectionStartedAt: Date?
    private var lastMeasuredHrAt: Date?
    private var elapsedOffset: TimeInterval = 0
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    // True between issuing a pause()/resume() and the matching didChangeTo settling.
    // `session.state` lags HealthKit's real transition, so under rapid pause/resume two
    // commands can both pass the `state == .running/.paused` guard and fire pause() twice,
    // and a redundant pause() makes HKWorkoutSession emit didFailWithError ("Unable to
    // perform 'pause' from current state 'Paused'"), which tears the whole session down.
    // This flag is the interlock: at most one in-flight pause/resume at a time. The intent
    // behind a command it turns away is never lost, because `lifecycle` keeps it and the
    // settling callback reconciles against it. All access is on the main actor
    // (handleCommand + didChangeTo both hop there), so it needs no lock.
    //
    // `end()` is deliberately NOT gated by it: a transition that never settles would leave
    // a live HKWorkoutSession that no command could stop. `endIssued` is the separate,
    // one-way latch that keeps the end itself from being issued twice (a pause settling
    // after the end was issued reconciles again, and HealthKit reports the intermediate
    // `.stopped` state before `.ended`). Cleared only by teardown, with the session.
    private var transitionInFlight = false
    private var endIssued = false
    // The newest lifecycle state the iPhone has asked for, plus the start generation and
    // the command ordering that make "newest intent wins" hold across asynchronous
    // HealthKit transitions and out-of-order WatchConnectivity delivery. Main-actor only,
    // like the rest of this type's mutable state.
    private var lifecycle = WatchLifecycleModel()
    private var elapsedTimer: Timer?
    private var lastHrSendAt: TimeInterval = 0
    // nil until HealthKit produces its first activeEnergyBurned sample for the
    // current session. Omitting the field from the payload lets the phone fall
    // through to its power-based formula instead of pinning the dashboard to 0.
    private var latestActiveKcal: Double?
    private var pendingSessionStatePayload: [String: Any]?

    private let hrType = HKQuantityType(.heartRate)
    private let aeType = HKQuantityType(.activeEnergyBurned)
    private let hrSendIntervalSeconds: TimeInterval = 1.0

    override private init() {
        super.init()
        activateWCSession()
        recoverOrphanedSession()
    }

    // watchOS persists HKWorkoutSession state across app termination. If a prior
    // ride ended while the Watch was unreachable, the iPhone's stop command was
    // dropped and the session is still running in HealthKit — so relaunching the
    // Watch app would auto-restore it and the UI would show "Workout In Progress"
    // even though nothing is active. Recover and end any such orphan on launch.
    private func recoverOrphanedSession() {
        wcLog("[WC-Watch] recoverOrphanedSession: querying HealthKit")
        healthStore.recoverActiveWorkoutSession { [weak self] session, error in
            guard let self else { return }
            if let error {
                wcLog("[WC-Watch] recoverOrphanedSession FAILED: \(error.localizedDescription)")
                DispatchQueue.main.async { self.recoveringSession = false }
                return
            }
            guard let session else {
                wcLog("[WC-Watch] recoverOrphanedSession: none found")
                DispatchQueue.main.async { self.recoveringSession = false }
                return
            }
            wcLog("[WC-Watch] recoverOrphanedSession: found session state=\(session.state.rawValue) — ending")
            // HKWorkoutSessionDelegate conformance is main-actor-isolated (inferred
            // from @Published state). The recover completion is nonisolated, so
            // assign the delegate on the main actor to satisfy Swift 6 concurrency.
            // Also recover the orphan's builder and discard it — the builder would
            // otherwise hold collected samples that HealthKit counts as in-progress.
            DispatchQueue.main.async {
                self.recoveringSession = false
                session.delegate = self
                self.session = session
                let orphanBuilder = session.associatedWorkoutBuilder()
                orphanBuilder.delegate = self
                self.builder = orphanBuilder
                // Latch the end rather than arming the pause/resume interlock: if this
                // orphan's `.ended` callback never lands, the interlock would otherwise stay
                // shut for the whole app launch.
                self.endIssued = true
                session.end()
            }
        }
    }

    // ── HealthKit authorization ────────────────────────────────────────────────

    private var requiredShare: Set<HKSampleType> { [HKObjectType.workoutType()] }
    private var requiredRead: Set<HKObjectType> { [hrType] }

    private func readHealthAccess(_ complete: @escaping (WatchHealthAccess) -> Void) {
        guard HKHealthStore.isHealthDataAvailable() else {
            complete(.unknown)
            return
        }
        healthStore.getRequestStatusForAuthorization(toShare: requiredShare, read: requiredRead) { [weak self] status, error in
            let workoutStatus = self?.healthStore.authorizationStatus(for: HKObjectType.workoutType()).rawValue ?? -1
            wcLog("[WC-Watch] Health access request=\(status.rawValue) workoutWrite=\(workoutStatus) error=\(error != nil)")
            DispatchQueue.main.async {
                guard let self else { return }
                complete(WatchHealthAccess.classify(
                    request: Self.requestStatus(status),
                    failed: error != nil,
                    workoutWrite: Self.workoutWrite(self.healthStore.authorizationStatus(for: HKObjectType.workoutType()))
                ))
            }
        }
    }

    private static func requestStatus(_ status: HKAuthorizationRequestStatus) -> WatchHealthAccess.RequestStatus {
        switch status {
        case .shouldRequest: return .shouldRequest
        case .unnecessary: return .unnecessary
        default: return .unknown
        }
    }

    private static func workoutWrite(_ status: HKAuthorizationStatus) -> WatchHealthAccess.WorkoutWrite {
        switch status {
        case .sharingAuthorized: return .authorized
        case .sharingDenied: return .denied
        default: return .notDetermined
        }
    }

    // Applies one change to the access state and reports the result. A live update only:
    // the phone pulls a fresh `check` whenever the Watch becomes reachable or active.
    private func updateAccess(_ change: (inout WatchAccessState) -> Void) {
        change(&access)
        guard let status = access.status else { return }
        wcLog("[WC-Watch] ride access=\(status.rawValue)")
        sendToPhone(["rideAccess": status.rawValue], .live)
    }

    private var rideConditions: WatchRideConditions {
        WatchRideConditions(foreground: isForeground, hasSession: session != nil,
                            recovering: recoveringSession, requestingAccess: access.isRequesting)
    }

    // Idle setup work (checking access, presenting the Health sheet) runs only while the
    // Watch is in the foreground with no session and no request already in flight.
    private var canRunIdleSetup: Bool {
        isForeground && session == nil && !access.isRequesting
    }

    // The Health sheet opens only from the rider's tap on the setup screen, so the
    // screen's hint (turn on Heart Rate under Read Access) is read before the sheet,
    // whose read toggles start off and whose read result HealthKit never reveals.
    private func refreshHealthAccess() {
        readHealthAccess { [weak self] health in
            guard let self, self.canRunIdleSetup else { return }
            self.updateAccess { $0.record(health) }
        }
    }

    // Explicit retry after a failed check; runs the same refresh as becoming active.
    func retryHealthAccess() {
        guard canRunIdleSetup else { return }
        refreshHealthAccess()
    }

    func requestHealthAccess() {
        guard canRunIdleSetup, access.canRequest else { return }
        updateAccess { $0.beginRequest() }
        DispatchQueue.main.asyncAfter(deadline: .now() + WatchRideTiming.setupPromptWaitSeconds) { [weak self] in
            guard let self, self.access.setup == .requesting else { return }
            self.updateAccess { $0.requestIsSlow() }
        }
        wcLog("[WC-Watch] Health request begin")
        healthStore.requestAuthorization(toShare: requiredShare, read: requiredRead.union([aeType])) { [weak self] success, error in
            wcLog("[WC-Watch] Health request completed success=\(success) error=\(error != nil)")
            DispatchQueue.main.async {
                guard let self else { return }
                self.access.endRequest()
                self.refreshHealthAccess()
            }
        }
    }

    func reportLegacyStart() {
        DispatchQueue.main.async {
            self.updateAccess { $0.noteLegacyPhone() }
        }
    }

    private func expireProvisionalRide() {
        if admission.hasExpired(now: ProcessInfo.processInfo.systemUptime) {
            applyCommand(.stop, sentAtMs: nil)
        }
    }

    private var hasFreshHeartRate: Bool {
        guard let lastMeasuredHrAt else { return false }
        return heartRate > 0 && (0...WatchRideTiming.freshSampleSeconds).contains(Date().timeIntervalSince(lastMeasuredHrAt))
    }

    private func rideReply(_ status: WatchRideStatus, attemptId: String? = nil, rideId: String? = nil,
                           bpm: Int? = nil) -> [String: Any] {
        var reply: [String: Any] = ["rideProtocol": 1, "status": status.rawValue]
        if let attemptId { reply["attemptId"] = attemptId }
        if let rideId { reply["rideId"] = rideId }
        if let bpm { reply["bpm"] = bpm }
        return reply
    }

    private func handleRideRequest(_ message: [String: Any], reply: @escaping ([String: Any]) -> Void) {
        guard message["rideProtocol"] as? Int == 1,
              let operation = message["rideOp"] as? String,
              let attemptId = message["attemptId"] as? String else {
            reply(rideReply(.unsupported))
            return
        }
        expireProvisionalRide()
        switch operation {
        case "check": answerCheck(attemptId: attemptId, reply: reply)
        case "start": answerStart(attemptId: attemptId, reply: reply)
        case "confirm": answerConfirm(attemptId: attemptId, reply: reply)
        case "active": answerActive(message, attemptId: attemptId, reply: reply)
        case "query": answerQuery(reply: reply)
        default: reply(rideReply(.unsupported))
        }
    }

    // Answers with the live Health result. The same blockers apply before and after the
    // asynchronous read, so a condition that appears during the read gets the same reply.
    private func answerCheck(attemptId: String, reply: @escaping ([String: Any]) -> Void) {
        let replyBlocked = { [unowned self] (status: WatchRideStatus) in
            reply(rideReply(status, attemptId: admission.attemptId, rideId: admission.rideId))
        }
        if let blocker = rideConditions.checkBlocker { replyBlocked(blocker); return }
        readHealthAccess { [weak self] health in
            guard let self else { return }
            if let blocker = self.rideConditions.checkBlocker { replyBlocked(blocker); return }
            self.updateAccess { $0.record(health) }
            if health == .ready, !attemptId.isEmpty {
                self.admission.offer(attemptId, now: ProcessInfo.processInfo.systemUptime)
            }
            reply(self.rideReply(health.status ?? .healthUnknown, attemptId: attemptId))
        }
    }

    // Opens the provisional session for a granted attempt. A duplicate start joins the
    // session it already opened.
    private func answerStart(attemptId: String, reply: @escaping ([String: Any]) -> Void) {
        let joinsOwnSession = { [unowned self] in
            admission.attemptId == attemptId && session != nil && !endIssued
        }
        if joinsOwnSession() { reply(rideReply(.collecting, attemptId: attemptId)); return }
        if let blocker = rideConditions.startBlocker { reply(rideReply(blocker)); return }
        readHealthAccess { [weak self] health in
            guard let self else { return }
            if joinsOwnSession() { reply(self.rideReply(.collecting, attemptId: attemptId)); return }
            if let blocker = self.rideConditions.startBlocker { reply(self.rideReply(blocker)); return }
            guard health == .ready else { reply(self.rideReply(health.status ?? .healthUnknown)); return }
            guard self.admission.start(attemptId, now: ProcessInfo.processInfo.systemUptime) else {
                reply(self.rideReply(.expired))
                return
            }
            self.applyCommand(.start, sentAtMs: nil)
            guard self.session != nil else { reply(self.rideReply(.failed)); return }
            reply(self.rideReply(.collecting, attemptId: attemptId))
            DispatchQueue.main.asyncAfter(deadline: .now() + WatchRideTiming.provisionalLeaseSeconds) { [weak self] in
                guard let self, self.admission.attemptId == attemptId else { return }
                self.expireProvisionalRide()
            }
        }
    }

    private func answerConfirm(attemptId: String, reply: @escaping ([String: Any]) -> Void) {
        guard admission.attemptId == attemptId, isCollectingFreshHeartRate else {
            reply(rideReply(.noHeartRate))
            return
        }
        reply(rideReply(.confirmed, attemptId: attemptId, bpm: heartRate))
    }

    // The phone committed the ride: bind its ride ID to the provisional session (or
    // re-confirm a session already bound to that ride).
    private func answerActive(_ message: [String: Any], attemptId: String, reply: @escaping ([String: Any]) -> Void) {
        let wasProvisional = admission.rideId == nil
        guard let rideId = message["rideId"] as? String, !rideId.isEmpty,
              canAttach(rideId: rideId),
              admission.activate(attemptId, ride: rideId, now: ProcessInfo.processInfo.systemUptime) else {
            reply(rideReply(.ended))
            return
        }
        if wasProvisional {
            let elapsed = (message["rideElapsedMs"] as? Double ?? 0) / 1000
            elapsedOffset = (builder?.elapsedTime ?? 0) - elapsed
            transition(to: .inProgress)
        }
        reply(rideReply(.active, attemptId: attemptId, rideId: rideId))
    }

    private func answerQuery(reply: @escaping ([String: Any]) -> Void) {
        guard let ownedId = admission.attemptId, session != nil, !endIssued else {
            reply(rideReply(session == nil && !recoveringSession ? .ended : .ending))
            return
        }
        let status: WatchRideStatus = admission.rideId == nil ? .collecting : .active
        reply(rideReply(status, attemptId: ownedId, rideId: admission.rideId, bpm: hasFreshHeartRate ? heartRate : nil))
    }

    // A running session whose builder is collecting and whose latest sample is fresh.
    private var isCollectingFreshHeartRate: Bool {
        !endIssued && session?.state == .running && collectionReady && hasFreshHeartRate
    }

    // A provisional session must be running to accept its first ride; a session already
    // bound to this ride may also be paused.
    private func canAttach(rideId: String) -> Bool {
        guard !endIssued, collectionReady, let state = session?.state else { return false }
        return state == .running || (state == .paused && admission.rideId == rideId)
    }

    // ── Workout lifecycle ──────────────────────────────────────────────────────

    private func startWorkout(configuration: HKWorkoutConfiguration) {
        wcLog("[WC-Watch] startWorkout called activityType=\(configuration.activityType.rawValue) locationType=\(configuration.locationType.rawValue)")
        if session != nil {
            wcLog("[WC-Watch] startWorkout: session already exists — no-op")
            return
        }

        isCheckingRide = true

        do {
            wcLog("[WC-Watch] startWorkout: creating HKWorkoutSession")
            let session = try HKWorkoutSession(healthStore: healthStore, configuration: configuration)
            wcLog("[WC-Watch] startWorkout: HKWorkoutSession created")
            session.delegate = self
            self.session = session

            // Builder acts as the sample-delivery pipe. dataSource is scoped to HR
            // only — no energy, distance, or cycling-specific types — so the builder
            // can never accumulate totals that would end up on a persisted workout.
            // (We never call finishWorkout; this is defence-in-depth.)
            let builder = session.associatedWorkoutBuilder()
            let dataSource = HKLiveWorkoutDataSource(healthStore: healthStore, workoutConfiguration: configuration)
            dataSource.enableCollection(for: hrType, predicate: nil)
            // Active energy is used as the cumulative session kcal source streamed to the
            // phone; HKLiveWorkoutBuilder computes it from HR + the wearer's Health profile
            // on `.cycling + .indoor`. We never persist it — the dataSource remains scoped
            // to sample delivery only, and `teardownSession` still calls `discardWorkout`.
            dataSource.enableCollection(for: aeType, predicate: nil)
            builder.dataSource = dataSource
            builder.delegate = self
            self.builder = builder

            wcLog("[WC-Watch] startWorkout: calling startActivity")
            let startDate = Date()
            collectionStartedAt = startDate
            session.startActivity(with: startDate)
            builder.beginCollection(withStart: startDate) { [weak self] success, error in
                DispatchQueue.main.async {
                    guard let self, self.builder === builder else { return }
                    guard success, error == nil else {
                        wcLog("[WC-Watch] beginCollection FAILED: \(error?.localizedDescription ?? "no collection")")
                        self.applyCommand(.stop, sentAtMs: nil)
                        self.publishSessionState(WatchSessionStatePayload.failed)
                        return
                    }
                    self.collectionReady = true
                    wcLog("[WC-Watch] beginCollection success")
                }
            }

            // Per WWDC23 session 10023: mirror the primary session back to the
            // iPhone companion so its `workoutSessionMirroringStartHandler` fires.
            // The iPhone already initiated the whole flow via `startWatchApp`, so
            // this closes the canonical loop.
            wcLog("[WC-Watch] startWorkout: calling startMirroringToCompanionDevice")
            session.startMirroringToCompanionDevice { success, error in
                if let error {
                    wcLog("[WC-Watch] startMirroringToCompanionDevice FAILED: \(error.localizedDescription)")
                    return
                }
                wcLog("[WC-Watch] startMirroringToCompanionDevice success=\(success)")
            }
        } catch {
            wcLog("[WC-Watch] startWorkout THREW: \(error.localizedDescription)")
            teardownSession()
            transition(to: .idle)
            publishSessionState(WatchSessionStatePayload.failed)
        }
    }

    // The iPhone owns the ride and forwards start/stop/pause/resume as commands; the Watch
    // owns the HKWorkoutSession, so only it can act on them. Every command goes through
    // here: it records the newest intent first, so a command that cannot act right now (a
    // transition still settling, an authorization still pending, no session yet) still
    // leaves behind the intent the next settled callback reconciles against.
    private func applyCommand(_ command: WatchLifecycleCommand, sentAtMs: Double?) {
        let decision = lifecycle.record(command, sentAtMs: sentAtMs)
        wcLog("[WC-Watch] applyCommand \(command.rawValue) applied=\(decision.intentApplied) desired=\(lifecycle.desired)")
        if decision.startGeneration != nil, session == nil {
            startWorkout(configuration: Self.cyclingConfiguration())
        }
        reconcile()
    }

    // Issues the one correction that brings the HKWorkoutSession in line with the iPhone's
    // newest intent, and nothing else. Called after every recorded command and after every
    // settled transition, which is what lets an intent that arrived mid-transition be
    // applied the moment the transition completes instead of being swallowed by the
    // interlock. Pausing stops the system workout timer and suspends HKLiveWorkoutBuilder
    // collection, so HR is no longer measured or streamed until resume.
    private func reconcile() {
        guard let session else { return }
        // An end already issued defers a pause or a resume for the same reason an unsettled
        // pause does: the session is on its way out and must not be handed another
        // transition. It never defers the end itself, which `endIssued` de-duplicates below.
        let deferTransitions = transitionInFlight || endIssued
        switch lifecycle.action(for: workoutState(of: session), transitionInFlight: deferTransitions) {
        case .none:
            return
        case .pause:
            wcLog("[WC-Watch] reconcile: pausing to match the desired state")
            transitionInFlight = true
            session.pause()
        case .resume:
            wcLog("[WC-Watch] reconcile: resuming to match the desired state")
            transitionInFlight = true
            session.resume()
        case .end:
            // Never deferred by the interlock, so it can also be reached again while the
            // end itself is settling; `endIssued` is what keeps it to one call.
            guard !endIssued else { return }
            wcLog("[WC-Watch] reconcile: ending to match the desired state")
            endIssued = true
            session.end()
        }
    }

    // `.notStarted` maps to `.none` rather than `.starting`: ending a session HealthKit has
    // not started yet is invalid, and the case self-heals because the `.running` callback
    // reconciles again.
    private func workoutState(of session: HKWorkoutSession) -> WatchWorkoutState {
        switch session.state {
        case .running:
            return .running
        case .paused:
            return .paused
        case .ended:
            return .ended
        case .prepared, .stopped:
            return .starting
        default:
            return .none
        }
    }

    // `discardWorkout` is the explicit "drop all collected data, do not persist"
    // operation on HKLiveWorkoutBuilder — the opposite of `finishWorkout`. This is
    // what guarantees the Watch never authors a ghost HKWorkout. Called on
    // session end and on orphan recovery.
    private func teardownSession() {
        if let builder {
            builder.discardWorkout()
            wcLog("[WC-Watch] discarded in-progress workout builder")
        }
        builder = nil
        session = nil
        admission.finish()
        collectionReady = false
        collectionStartedAt = nil
        lastMeasuredHrAt = nil
        isCheckingRide = false
        canStopWatchMeasuring = false
        elapsedOffset = 0
        lastHrSendAt = 0
        // Clear before the next session's first delegate callback so a stale
        // cumulative value is never piggy-backed onto the first HR payload.
        latestActiveKcal = nil
        transitionInFlight = false
        endIssued = false
        stopElapsedTimer(reset: true)
        lastHrAt = nil
    }

    // ── Elapsed time ─────────────────────────────────────────────────────────────
    // Ticks once a second on the main run loop, publishing the builder's elapsed time
    // (which already excludes paused intervals). The view re-renders from this and also
    // recomputes HR freshness on each tick.
    private func startElapsedTimer() {
        DispatchQueue.main.async { [self] in
            self.elapsedTimer?.invalidate()
            let timer = Timer(timeInterval: 1.0, repeats: true) { [weak self] _ in
                guard let self else { return }
                let interval = self.builder?.elapsedTime ?? 0
                self.elapsedSeconds = Int(max(0, interval - self.elapsedOffset))
            }
            RunLoop.main.add(timer, forMode: .common)
            self.elapsedTimer = timer
        }
    }

    private func stopElapsedTimer(reset: Bool) {
        DispatchQueue.main.async {
            self.elapsedTimer?.invalidate()
            self.elapsedTimer = nil
            if reset { self.elapsedSeconds = 0 }
        }
    }

    // ── WatchConnectivity ──────────────────────────────────────────────────────

    private func activateWCSession() {
        wcLog("[WC-Watch] activateWCSession called")
        guard WCSession.isSupported() else {
            wcLog("[WC-Watch] WCSession not supported")
            return
        }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    // Returns the local reachability snapshot the probe went out with, or nil when the
    // guards rejected it and nothing was sent.
    @discardableResult
    private func probePhoneConnection(trigger: String) -> Bool? {
        let session = WCSession.default
        guard isForeground, self.session == nil, session.activationState == .activated,
              session.isCompanionAppInstalled else { return nil }

        let probeId = UUID().uuidString
        let sentAt = ProcessInfo.processInfo.systemUptime
        let reachable = session.isReachable
        wcLog("[WC-Watch] connection probe sent id=\(probeId) reachable=\(reachable) trigger=\(trigger)")
        // Record the delivery result even when the local reachability snapshot is false.
        session.sendMessage(["connectionProbe": probeId], replyHandler: { reply in
            guard reply["connectionProbe"] as? String == probeId,
                  let phoneReachable = reply["reachable"] as? Bool else {
                wcLog("[WC-Watch] connection probe unexpected reply id=\(probeId)")
                return
            }
            let elapsedMs = Int((ProcessInfo.processInfo.systemUptime - sentAt) * 1000)
            wcLog("[WC-Watch] connection probe reply id=\(probeId) phoneReachable=\(phoneReachable) elapsedMs=\(elapsedMs)")
        }, errorHandler: { error in
            wcLog("[WC-Watch] connection probe failed id=\(probeId) error=\(error.localizedDescription)")
        })
        probeRetry.recordSend(reachable: reachable)
        return reachable
    }

    // Forwards the Watch app's foreground/background lifecycle to the iPhone for
    // observability — an event-driven "is the Watch app running" signal that, unlike
    // `isReachable`, does not flap when the screen merely dims. Best-effort live send;
    // the transition is captured in the Watch's wc.log regardless of reachability.
    func reportAppState(_ state: String) {
        let session = WCSession.default
        wcLog("[WC-Watch] appState -> \(state) WC=\(session.activationState.rawValue) reachable=\(session.isReachable)")
        isForeground = state == "active"
        expireProvisionalRide()
        if isForeground {
            probeRetry.activate()
            refreshHealthAccess()
            probePhoneConnection(trigger: "app-active")
        } else {
            probeRetry.deactivate()
        }
        sendToPhone(["watchAppState": state, "sentAtMs": Date().timeIntervalSince1970 * 1000], .live)
    }

    // The one place that maps a delivery class onto WatchConnectivity transports.
    @discardableResult
    private func sendToPhone(_ payload: [String: Any], _ delivery: PhoneDelivery) -> PhoneSendOutcome {
        let session = WCSession.default
        guard session.activationState == .activated else { return .notActivated }
        let reachable = session.isReachable
        if reachable { session.sendMessage(payload, replyHandler: nil) }
        switch delivery {
        case .live:
            break
        case .liveAndLatest:
            do {
                try session.updateApplicationContext(payload)
            } catch {
                wcLog("[WC-Watch] updateApplicationContext FAILED keys=\(Array(payload.keys)): \(error.localizedDescription)")
            }
        case .liveOrQueued:
            if !reachable { session.transferUserInfo(payload) }
        }
        return reachable ? .sentLive : .notLive
    }

    // Forwards a wrist-initiated ride control (Pause / Resume / End) to the iPhone, which
    // owns the ride. Live via sendMessage when reachable; otherwise queued FIFO via
    // transferUserInfo so it still arrives when the iPhone next wakes — the same delivery
    // contract the iPhone uses for its own commands. The Watch does NOT touch its own
    // HKWorkoutSession here; the iPhone's resulting pause/stop command does that.
    func requestControl(_ action: WatchControlAction) {
        wcLog("[WC-Watch] requestControl action=\(action.rawValue)")
        guard let attemptId = admission.attemptId, admission.rideId != nil else { return }
        if action == .end {
            DispatchQueue.main.asyncAfter(deadline: .now() + WatchRideTiming.stopFallbackSeconds) { [weak self] in
                guard let self, self.admission.attemptId == attemptId, !self.endIssued else { return }
                self.canStopWatchMeasuring = true
            }
        }
        let payload: [String: Any] = [
            WatchControlPayload.key: action.rawValue,
            "sentAtMs": Date().timeIntervalSince1970 * 1000,
            "attemptId": attemptId,
        ]
        switch sendToPhone(payload, .liveOrQueued) {
        case .notActivated:
            wcLog("[WC-Watch] requestControl dropped: WC not activated")
            return
        case .notLive:
            wcLog("[WC-Watch] requestControl: unreachable, queued via transferUserInfo")
            if action == .end { canStopWatchMeasuring = true }
        case .sentLive:
            break
        }
        // Immediate tactile confirmation that the tap registered — the iPhone round-trip
        // (which actually pauses/ends the session) lands a beat later with its own haptic.
        WKInterfaceDevice.current().play(.click)
    }

    func stopWatchMeasuring() {
        guard canStopWatchMeasuring else { return }
        applyCommand(.stop, sentAtMs: nil)
    }

    private func sendHrToPhone(_ bpm: Int) {
        guard let attemptId = admission.attemptId, admission.rideId != nil else { return }
        var payload: [String: Any] = [
            "hr": bpm,
            "sentAtMs": Date().timeIntervalSince1970 * 1000,
            "attemptId": attemptId,
        ]
        if let kcal = latestActiveKcal {
            payload["activeKcal"] = kcal
        }
        guard sendToPhone(payload, .liveAndLatest) != .notActivated else {
            wcLog("[WC-Watch] sendHrToPhone dropped: WC not activated")
            return
        }

        // T5 mirrored-session leg: the only channel that keeps delivering while the Watch
        // screen is dimmed (app still frontmost during an active session).
        if let workoutSession = self.session {
            do {
                let data = try JSONSerialization.data(withJSONObject: payload)
                Task {
                    do {
                        try await workoutSession.sendToRemoteWorkoutSession(data: data)
                    } catch {
                        wcLog("[WC-Watch] sendHrToPhone: sendToRemoteWorkoutSession FAILED: \(error.localizedDescription)")
                    }
                }
            } catch {
                wcLog("[WC-Watch] sendHrToPhone: payload encode FAILED: \(error.localizedDescription)")
            }
        } else {
            wcLog("[WC-Watch] sendHrToPhone: missing workout session for mirrored payload")
        }
    }

    private func publishSessionState(_ state: String, reason: String? = nil) {
        wcLog("[WC-Watch] publishSessionState state=\(state)")
        var payload: [String: Any] = [
            "sessionState": state,
            "sentAtMs": Date().timeIntervalSince1970 * 1000,
        ]
        if let attemptId = admission.attemptId { payload["attemptId"] = attemptId }
        if let reason { payload["reason"] = reason }
        let outcome = sendToPhone(payload, .liveAndLatest)
        wcLog("[WC-Watch] publishSessionState state=\(state) outcome=\(outcome)")
        // Held until activation completes; the activation callback flushes it.
        if outcome == .notActivated { pendingSessionStatePayload = payload }
    }

    // ── Display state + haptics ────────────────────────────────────────────────

    // Always defers to a later main turn (even when called from the main actor) so the UI
    // state / haptic / timer settle after the caller's synchronous work — e.g. callers may
    // run `transition(to:)` then publishSessionState/teardownSession in the same turn, and
    // `displayState` is intentionally NOT observed to be set synchronously on return.
    private func transition(to state: WatchDisplayState) {
        DispatchQueue.main.async {
            let previous = self.displayState
            guard previous != state else { return }
            self.displayState = state
            switch state {
            case .inProgress:
                self.startElapsedTimer()
            case .idle:
                self.heartRate = 0
                self.stopElapsedTimer(reset: true)
            case .paused:
                break // keep the timer; the builder freezes elapsedTime while paused
            }
            self.playHaptic(for: state, from: previous)
        }
    }

    private func playHaptic(for state: WatchDisplayState, from previous: WatchDisplayState) {
        let device = WKInterfaceDevice.current()
        switch (previous, state) {
        case (.idle, .inProgress), (.paused, .inProgress):
            device.play(.start)
        case (.inProgress, .idle), (.paused, .idle):
            device.play(.success)
        case (.inProgress, .paused):
            device.play(.stop)
        default:
            break
        }
    }
}

// MARK: - HKWorkoutSessionDelegate

extension WorkoutManager: HKWorkoutSessionDelegate {
    func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
                        from fromState: HKWorkoutSessionState, date: Date) {
        wcLog("[WC-Watch] HKWorkoutSession didChangeTo \(toState.rawValue) from \(fromState.rawValue)")
        // HealthKit delivers this off the main actor; hop on before publishSessionState
        // (pendingSessionStatePayload) and teardownSession (session/builder/…) run.
        DispatchQueue.main.async {
            // Only the session we currently own may move our state. A callback from a
            // session we have already torn down (the `beginCollection` failure path ends it
            // and tears down immediately, and orphan recovery can be superseded by a new
            // ride) must not release the interlock, publish a state, or tear down the
            // session that replaced it.
            guard workoutSession === self.session else {
                wcLog("[WC-Watch] didChangeTo \(toState.rawValue) from a session we no longer own, ignoring")
                return
            }
            // The transition HealthKit was performing has settled: release the interlock
            // so the next correction can be issued.
            self.transitionInFlight = false
            if toState == .running {
                if self.admission.rideId != nil { self.transition(to: .inProgress) }
                self.publishSessionState(WatchSessionStatePayload.started)
            } else if toState == .paused {
                // iPhone initiated the pause (it sent the command), so we don't echo a
                // session-state event back — just reflect it on the Watch. The system
                // workout timer and HR collection are paused by HealthKit.
                self.transition(to: .paused)
            } else if toState == .ended {
                self.transition(to: .idle)
                self.publishSessionState(WatchSessionStatePayload.ended)
                self.teardownSession()
            }
            // Apply whatever intent arrived while the transition was in flight. This is what
            // keeps a Resume issued mid-pause, or a Stop issued mid-pause, from being lost.
            self.reconcile()
        }
    }

    func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        wcLog("[WC-Watch] HKWorkoutSession didFailWithError: \(error.localizedDescription)")
        DispatchQueue.main.async {
            // The same ownership rule as `didChangeTo`. A failure reported by a session we
            // have already torn down must not tear down the session that replaced it, which
            // would drop our only reference to a live HKWorkoutSession and leave a ride no
            // command from either device could end.
            guard workoutSession === self.session else {
                wcLog("[WC-Watch] didFailWithError from a session we no longer own, ignoring")
                return
            }
            self.transition(to: .idle)
            let reason = (error as? HKError)?.code == .errorAnotherWorkoutSessionStarted ? "workout-interrupted" : nil
            self.publishSessionState(WatchSessionStatePayload.failed, reason: reason)
            self.teardownSession()
        }
    }
}

// MARK: - WCSessionDelegate

extension WorkoutManager: WCSessionDelegate {
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
                 error: Error?) {
        wcLog("[WC-Watch] activationDidCompleteWith state=\(activationState.rawValue) error=\(error?.localizedDescription ?? "nil") reachable=\(session.isReachable)")
        let activationOK = activationState == .activated && error == nil
        // Delivered off the main actor; hop on before reading/clearing
        // pendingSessionStatePayload.
        DispatchQueue.main.async {
            guard activationOK else { return }
            self.probePhoneConnection(trigger: "wc-activated")
            guard let payload = self.pendingSessionStatePayload else { return }
            self.pendingSessionStatePayload = nil

            wcLog("[WC-Watch] flushing pending session state payload")
            self.sendToPhone(payload, .liveAndLatest)
        }
    }

    func sessionReachabilityDidChange(_ session: WCSession) {
        let reachable = session.isReachable
        wcLog("[WC-Watch] sessionReachabilityDidChange reachable=\(reachable)")
        // Delivered off the main actor; the retry budget and session state live on it.
        DispatchQueue.main.async {
            guard self.probeRetry.shouldRetry(reachable: reachable),
                  self.probePhoneConnection(trigger: "reachability-retry") != nil else { return }
            // Spend the retry even if reachability flapped back to false by send time.
            self.probeRetry.deactivate()
        }
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        wcLog("[WC-Watch] didReceiveMessage keys=\(Array(message.keys))")
        handleCommand(in: message, source: "message")
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any],
                 replyHandler: @escaping ([String: Any]) -> Void) {
        DispatchQueue.main.async {
            self.handleRideRequest(message, reply: replyHandler)
        }
    }

    // iPhone queues `stop` via transferUserInfo when the Watch is unreachable at
    // end-of-ride, so an orphaned HKWorkoutSession is ended the next time the
    // Watch wakes. Delivered in the background without foregrounding the app.
    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        wcLog("[WC-Watch] didReceiveUserInfo keys=\(Array(userInfo.keys))")
        handleCommand(in: userInfo, source: "userInfo")
    }

    private func handleCommand(in payload: [String: Any], source: String) {
        guard let raw = payload[WatchCommandPayload.command] as? String,
              let command = WatchLifecycleCommand(rawValue: raw) else { return }
        // The iPhone stamps every command with the wall clock at the moment the intent was
        // formed. It reaches the Watch over two transports (sendMessage while reachable,
        // transferUserInfo queued while not), so arrival order is not intent order.
        let sentAtMs = (payload[WatchCommandPayload.sentAtMs] as? NSNumber)?.doubleValue
        wcLog("[WC-Watch] handleCommand cmd=\(raw) sentAtMs=\(sentAtMs.map { String($0) } ?? "nil") source=\(source)")
        // WCSession delivers messages/user-info on a background queue; hop onto the
        // main actor before driving the session (start/stop/pause/resume touch
        // session + builder).
        DispatchQueue.main.async {
            guard command != .start else { self.reportLegacyStart(); return }
            guard let attemptId = payload["attemptId"] as? String else { return }
            self.expireProvisionalRide()
            if command == .stop { self.admission.cancelGrant(attemptId) }
            guard self.admission.attemptId == attemptId else { return }
            guard command == .stop || self.admission.rideId != nil else { return }
            self.applyCommand(command, sentAtMs: sentAtMs)
        }
    }

    private static func cyclingConfiguration() -> HKWorkoutConfiguration {
        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .cycling
        configuration.locationType = .indoor
        return configuration
    }
}

// MARK: - HKLiveWorkoutBuilderDelegate

// The builder is used purely as a sample-delivery pipe: during an active
// HKWorkoutSession its delegate continues firing while the Watch display is
// dimmed, which HKAnchoredObjectQuery's updateHandler does not. We read the
// latest HR from `statistics(for:)` and forward it to the iPhone. We never
// call `finishWorkout` — `teardownSession` calls `discardWorkout` instead.
extension WorkoutManager: HKLiveWorkoutBuilderDelegate {
    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder,
                        didCollectDataOf collectedTypes: Set<HKSampleType>) {
        // Read the statistics on the builder's own delivery queue, capture plain
        // values, then hop onto the main actor to mutate state (latestActiveKcal,
        // lastHrSendAt) and send. Active energy arrives as its own collection event;
        // record the cumulative session total so the next HR tick piggy-backs it onto
        // the payload. HR stays the single throttle source to preserve 1 Hz cadence.
        var kcal: Double?
        if collectedTypes.contains(aeType),
           let energyStats = workoutBuilder.statistics(for: aeType),
           let energyQuantity = energyStats.sumQuantity() {
            kcal = energyQuantity.doubleValue(for: .kilocalorie())
        }

        guard collectedTypes.contains(hrType),
              let stats = workoutBuilder.statistics(for: hrType),
              let quantity = stats.mostRecentQuantity(),
              let measuredAt = stats.mostRecentQuantityDateInterval()?.end else {
            // Energy can land without HR; still record the latest cumulative value.
            if let kcal {
                DispatchQueue.main.async {
                    guard self.builder === workoutBuilder else { return }
                    self.latestActiveKcal = kcal
                }
            }
            return
        }
        let value = quantity.doubleValue(for: HKUnit(from: "count/min"))
        guard value.isFinite, value >= 1, value < Double(Int.max) else {
            wcLog("[WC-Watch] HR sample dropped: invalid value")
            return
        }
        let bpm = Int(value)
        DispatchQueue.main.async {
            guard self.builder === workoutBuilder else { return }
            guard let collectionStartedAt = self.collectionStartedAt, measuredAt >= collectionStartedAt else {
                wcLog("[WC-Watch] HR sample dropped: measured before collection started")
                return
            }
            self.expireProvisionalRide()
            guard !self.endIssued else { return }
            if let kcal { self.latestActiveKcal = kcal }
            if self.lastMeasuredHrAt == nil {
                wcLog("[WC-Watch] first HR sample of the session bpm=\(bpm)")
            }
            self.heartRate = bpm
            self.lastMeasuredHrAt = measuredAt
            self.lastHrAt = Date()
            // Before the phone commits, a fresh sample is announced as start proof only.
            if self.admission.rideId == nil, let attemptId = self.admission.attemptId {
                if self.isCollectingFreshHeartRate {
                    let outcome = self.sendToPhone(["rideProof": attemptId], .live)
                    wcLog("[WC-Watch] rideProof attempt=\(attemptId) outcome=\(outcome)")
                }
                return
            }
            let now = Date().timeIntervalSinceReferenceDate
            if now - self.lastHrSendAt >= self.hrSendIntervalSeconds {
                self.lastHrSendAt = now
                self.sendHrToPhone(bpm)
            }
        }
    }
}
