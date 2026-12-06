// Desired-lifecycle model for the Watch companion's HKWorkoutSession.
//
// The iPhone owns the ride; the Watch owns the HKWorkoutSession, so every ride control
// reaches the Watch as an asynchronous command and every state change it triggers settles
// asynchronously too (a HealthKit transition callback, or a Health authorization prompt).
// Guarding that work with "what is the session doing right now" lets whichever callback
// happens to land last decide the outcome, and the newer intent is lost: a Resume issued
// while a pause was still settling used to be swallowed by the in-flight interlock and
// never re-applied, and a Stop that arrived while authorization was still pending used to
// be dropped for want of a session, after which the authorization opened a workout for a
// ride that had already ended.
//
// This type holds the intent instead of inferring it: the newest intent the iPhone has
// expressed, the generation of the start it belongs to, and the send stamp that orders
// commands which the two WatchConnectivity transports can deliver out of order.
// `WorkoutManager` is the only thing that turns a decision here into a HealthKit call.
//
// Deliberately free of HealthKit, WatchConnectivity and WatchKit imports so the ordering
// rules can be exercised on their own (see `native-tests/WatchLifecycleTests.swift`).

/// The lifecycle state the iPhone has most recently asked the Watch for.
enum WatchLifecycleIntent {
    case idle
    case running
    case paused
}

// MARK: - Ride protocol vocabulary

/// Timing limits of the pre-ride protocol (pre-ride spec, "Timing limits"). The iPhone's
/// own budgets live in `watchRideStart.ts` and are sized to fit inside these.
enum WatchRideTiming {
    /// How long a successful `check` authorizes a `start` for the same attempt.
    static let startGrantSeconds: Double = 5
    /// How long a provisional session waits for the phone's active-ride announcement.
    static let provisionalLeaseSeconds: Double = 30
    /// How long the Health sheet may stay open before the Watch offers return guidance.
    static let setupPromptWaitSeconds: Double = 30
    /// The oldest heart-rate sample that still counts as proof or confirmation.
    static let freshSampleSeconds: Double = 5
    /// How long an End request waits for the phone before offering a local stop.
    static let stopFallbackSeconds: Double = 3
}

/// Every status the Watch reports to the iPhone, in ride replies and `rideAccess`
/// updates. Raw values are the wire contract; the iPhone mirrors them as
/// `WatchRideStatus` in `modules/watch-connectivity/src/index.ts`.
enum WatchRideStatus: String {
    // Health access
    case ready
    case permissions
    case workoutDenied = "workout-denied"
    case healthUnknown = "health-unknown"
    case settingUp = "setting-up"
    case setupPending = "setup-pending"
    case unsupported
    // Request eligibility and session progress
    case busy
    case unreachable
    case expired
    case failed
    case collecting
    case noHeartRate = "no-heart-rate"
    case confirmed
    case active
    case ended
    case ending
}

/// What HealthKit reports about the ride's required types, reduced to what a ride needs.
/// HealthKit never reveals heart-rate *read* access; only a fresh sample proves it.
enum WatchHealthAccess: Equatable {
    /// No check has finished yet. Watch-local: there is nothing to report to the phone.
    case checking
    case unknown
    case permissions
    case workoutDenied
    case ready

    enum RequestStatus { case shouldRequest, unnecessary, unknown }
    enum WorkoutWrite { case notDetermined, denied, authorized }

    static func classify(request: RequestStatus, failed: Bool, workoutWrite: WorkoutWrite) -> WatchHealthAccess {
        guard !failed else { return .unknown }
        switch (request, workoutWrite) {
        case (.unknown, _): return .unknown
        case (.shouldRequest, _): return .permissions
        case (.unnecessary, .denied): return .workoutDenied
        case (.unnecessary, .authorized): return .ready
        case (.unnecessary, .notDetermined): return .unknown
        }
    }

    var status: WatchRideStatus? {
        switch self {
        case .checking: return nil
        case .unknown: return .healthUnknown
        case .permissions: return .permissions
        case .workoutDenied: return .workoutDenied
        case .ready: return .ready
        }
    }
}

/// The Watch's Health-access state as one value: the last HealthKit result, the
/// single-flight authorization request, and the legacy-phone notice. `status` is what the
/// Watch shows and reports; setup progress never overwrites the HealthKit result.
struct WatchAccessState {
    enum Setup { case idle, requesting, waiting }

    private(set) var health: WatchHealthAccess = .checking
    private(set) var setup: Setup = .idle
    private var legacyPhone = false

    var isRequesting: Bool { setup != .idle }
    var canRequest: Bool { setup == .idle && health == .permissions }

    /// nil until the first check finishes.
    var status: WatchRideStatus? {
        if legacyPhone { return .unsupported }
        switch setup {
        case .requesting: return .settingUp
        case .waiting: return .setupPending
        case .idle: return health.status
        }
    }

    mutating func record(_ health: WatchHealthAccess) {
        self.health = health
        legacyPhone = false
    }

    mutating func beginRequest() { setup = .requesting }

    mutating func requestIsSlow() {
        if setup == .requesting { setup = .waiting }
    }

    // The pre-request result is stale once the rider has answered the sheet; report
    // "checking" until the follow-up read records the new result.
    mutating func endRequest() {
        setup = .idle
        health = .checking
    }

    mutating func noteLegacyPhone() { legacyPhone = true }
}

/// The Watch-side conditions that decide whether a ride request may proceed. Evaluated
/// both before and after the asynchronous Health read, so the same condition always
/// produces the same reply.
struct WatchRideConditions {
    var foreground: Bool
    var hasSession: Bool
    var recovering: Bool
    var requestingAccess: Bool

    /// Why a `check` cannot be answered with the Health result, or nil when it can.
    var checkBlocker: WatchRideStatus? {
        if hasSession || recovering { return .busy }
        if !foreground { return .unreachable }
        if requestingAccess { return .settingUp }
        return nil
    }

    /// Why a new `start` cannot open a session, or nil when it can.
    var startBlocker: WatchRideStatus? {
        if !foreground || hasSession || recovering { return .unreachable }
        if requestingAccess { return .settingUp }
        return nil
    }
}

struct WatchRideAdmission {
    private(set) var attemptId: String?
    private(set) var rideId: String?
    private var grant: (id: String, expiresAt: Double)?
    private var leaseEndsAt: Double?

    mutating func offer(_ id: String, now: Double) {
        grant = (id, now + WatchRideTiming.startGrantSeconds)
    }

    mutating func start(_ id: String, now: Double) -> Bool {
        if attemptId == id { return !hasExpired(now: now) }
        guard attemptId == nil, let grant, grant.id == id, now < grant.expiresAt else { return false }
        self.grant = nil
        attemptId = id
        leaseEndsAt = now + WatchRideTiming.provisionalLeaseSeconds
        return true
    }

    mutating func activate(_ id: String, ride: String, now: Double) -> Bool {
        guard attemptId == id, !hasExpired(now: now) else { return false }
        if let rideId { return rideId == ride }
        rideId = ride
        leaseEndsAt = nil
        return true
    }

    mutating func cancelGrant(_ id: String) {
        if grant?.id == id { grant = nil }
    }

    func hasExpired(now: Double) -> Bool {
        leaseEndsAt.map { now >= $0 } ?? false
    }

    mutating func finish() {
        attemptId = nil
        rideId = nil
        leaseEndsAt = nil
    }
}

/// Budget for the diagnostic Watch -> iPhone connection probe. Each foreground activation
/// allows one extra probe when the Watch's own reachability turns true, unless a probe of
/// that activation already went out while reachable. A probe the guards reject spends
/// nothing.
struct WatchProbeRetry {
    private var armed = false

    mutating func activate() { armed = true }

    mutating func deactivate() { armed = false }

    mutating func recordSend(reachable: Bool) {
        if reachable { armed = false }
    }

    func shouldRetry(reachable: Bool) -> Bool { armed && reachable }
}

/// A ride control as it arrives from the iPhone. Raw values match the `cmd` payload the
/// iPhone module sends.
enum WatchLifecycleCommand: String {
    case start
    case stop
    case pause
    case resume

    var intent: WatchLifecycleIntent {
        switch self {
        case .start, .resume:
            return .running
        case .pause:
            return .paused
        case .stop:
            return .idle
        }
    }
}

/// The Watch's own HKWorkoutSession, reduced to what a lifecycle decision needs.
/// `none` covers both "never created" and "torn down"; `starting` covers the window
/// between creating the session and HealthKit reporting it running, where the only
/// meaningful correction is to abandon the ride.
enum WatchWorkoutState {
    case none
    case starting
    case running
    case paused
    case ended
}

/// What the manager should do to the session to match the current intent.
enum WatchLifecycleAction {
    case none
    case pause
    case resume
    case end
}

/// Outcome of recording one iPhone command.
struct WatchLifecycleDecision {
    /// True when the command was the newest intent seen and moved the desired state.
    let intentApplied: Bool
    /// Non-nil when the manager should run the authorization and start sequence. The
    /// value is the generation that sequence must still match when it completes.
    let startGeneration: Int?
}

struct WatchLifecycleModel {
    /// The newest lifecycle state the iPhone asked for. Every settled transition is
    /// reconciled against this rather than against the callback that just landed.
    private(set) var desired: WatchLifecycleIntent = .idle

    /// Send stamp of the newest command whose intent was applied. The iPhone reaches the
    /// Watch over two transports: `sendMessage` while reachable, `transferUserInfo`
    /// (queued, delivered whenever the Watch next wakes) while not. A pause queued with
    /// the wrist down can therefore land after a resume sent live, so commands are ordered
    /// by the iPhone's own send stamp instead of by arrival. Monotonic wall clock, and
    /// deliberately never reset between rides, exactly like the iPhone's sample de-dup
    /// high-water mark.
    private(set) var lastCommandSentAtMs: Double?

    /// Bumped by every start request and by every applied stop. An authorization or start
    /// sequence carries the value it was issued under and gives up once it is no longer
    /// current, so a completion that lands late can never resurrect a cancelled start.
    private(set) var startGeneration = 0

    /// Records one iPhone command.
    ///
    /// A command older than the newest one already applied never moves the desired state
    /// backwards. `start` is the exception on the action side: it is not only an intent but
    /// the only trigger that creates a session, so an overtaken start still opens its
    /// session (unless a stop has since made the desired state `idle`) and the session then
    /// reconciles to the newer intent, rather than leaving the Watch out of the ride.
    mutating func record(_ command: WatchLifecycleCommand, sentAtMs: Double?) -> WatchLifecycleDecision {
        let isNewest = isNewer(sentAtMs)
        if isNewest {
            if let sentAtMs {
                lastCommandSentAtMs = sentAtMs
            }
            desired = command.intent
        }

        switch command {
        case .start:
            guard desired != .idle else {
                return WatchLifecycleDecision(intentApplied: isNewest, startGeneration: nil)
            }
            startGeneration += 1
            return WatchLifecycleDecision(intentApplied: isNewest, startGeneration: startGeneration)
        case .stop:
            guard isNewest else {
                return WatchLifecycleDecision(intentApplied: false, startGeneration: nil)
            }
            // Invalidate any authorization or start still in flight. This is the half the
            // old `guard let session else { return }` could not do.
            startGeneration += 1
            return WatchLifecycleDecision(intentApplied: true, startGeneration: nil)
        case .pause, .resume:
            return WatchLifecycleDecision(intentApplied: isNewest, startGeneration: nil)
        }
    }

    /// Whether a start sequence issued under `generation` may still open a session.
    ///
    /// The generation alone is the whole test: every applied stop bumps it, and a stop that
    /// is not the newest command moves neither the generation nor the desired state, so a
    /// current generation can never coexist with an `idle` intent.
    func mayStart(generation: Int) -> Bool {
        return generation == startGeneration
    }

    /// The single correction that brings the session in line with the desired state.
    ///
    /// A pause or a resume waits while a transition is in flight: the duplicate-transition
    /// interlock is what keeps a redundant `pause()` from making HealthKit fail the whole
    /// session, so it stays, and the intent is not lost by waiting because the settling
    /// callback asks again. `.end` is deliberately exempt. Ending is valid from every state
    /// the session can be in here, and a pause or resume that never settles would otherwise
    /// wedge the interlock shut and strand a live HKWorkoutSession that no command from
    /// either device could stop. Never returns an action that would create a session: only a
    /// `start` does that, so a stray pause or resume can never spin one up.
    func action(for state: WatchWorkoutState, transitionInFlight: Bool) -> WatchLifecycleAction {
        switch state {
        case .none, .ended:
            return .none
        case .starting:
            // Nothing to pause or resume yet. Ending is valid and must not wait, otherwise a
            // ride cancelled during start-up leaks a workout.
            return desired == .idle ? .end : .none
        case .running:
            switch desired {
            case .idle:
                return .end
            case .paused:
                return transitionInFlight ? .none : .pause
            case .running:
                return .none
            }
        case .paused:
            switch desired {
            case .idle:
                return .end
            case .running:
                return transitionInFlight ? .none : .resume
            case .paused:
                return .none
            }
        }
    }

    private func isNewer(_ sentAtMs: Double?) -> Bool {
        guard let sentAtMs, let last = lastCommandSentAtMs else {
            // No stamp on either side means no ordering information: apply as-is.
            return true
        }
        return sentAtMs > last
    }
}
