import ExpoModulesCore
import HealthKit
import WatchConnectivity

fileprivate enum WCFileLog {
  static let url: URL = {
    let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
    let u = dir.appendingPathComponent("wc.log")
    let timestamp = ISO8601DateFormatter()
    timestamp.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    try? "=== iPhone WC log started \(timestamp.string(from: Date())) ===\n".write(to: u, atomically: false, encoding: .utf8)
    return u
  }()
  private static let formatter: DateFormatter = {
    let f = DateFormatter()
    f.dateFormat = "HH:mm:ss.SSS"
    return f
  }()
  static func write(_ line: String) {
    let ts = formatter.string(from: Date())
    let entry = "[\(ts)] \(line)\n"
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

fileprivate func wcLog(_ message: String) {
  NSLog("%@", message)
  WCFileLog.write(message)
}

fileprivate enum PayloadKey {
  static let heartRate = "hr"
  static let activeKcal = "activeKcal"
  static let sessionState = "sessionState"
  static let sentAtMs = "sentAtMs"
  static let command = "cmd"
  // Ride-control request sent FROM the Watch (the wrist acting as a remote):
  // "pause" | "resume" | "end". Distinct from `command`, which flows iPhone→Watch.
  static let watchControl = "watchControl"
  static let attemptId = "attemptId"
}

fileprivate enum WatchCommand {
  static let stop = "stop"
  static let pause = "pause"
  static let resume = "resume"
}

public class WatchConnectivityModule: Module {
  // Single isolation domain for the module's mutable state. activationPromises,
  // activeAttemptId, mirroredSession and sample ordering are all read/written
  // from several queues (the module call queue, the
  // HealthKit mirroring handler, and WCSession/HKWorkoutSession delegate callbacks),
  // so every access is funnelled through this serial queue.
  private let stateQueue = DispatchQueue(label: "com.omnibike.watchconnectivity.state")
  fileprivate var activationPromises: [Promise] = []
  private let healthStore = HKHealthStore()
  private lazy var sessionDelegate: SessionDelegateProxy = SessionDelegateProxy(module: self)
  private var mirroredSession: HKWorkoutSession?
  private var activeAttemptId: String?
  // Monotonic high-water mark for emitted HR/kcal sample timestamps. The Watch fans the
  // same ~1 Hz payload across three transports (sendMessage, mirrored session,
  // applicationContext), each stamped with the same sentAtMs; this de-dups them so a
  // sample reaches JS exactly once. Guarded by stateQueue.
  //
  // Correctness rests on sentAtMs being monotonic wall-clock (`Date().timeIntervalSince1970`
  // on the Watch): each ride's first sample is newer than the previous ride's last, so it is
  // deliberately NOT reset between sessions. A backward clock adjustment between samples (NTP
  // / manual) would drop real samples until the clock catches up — acceptable (rare, and HR
  // staleness self-heals via the 15 s freshness gate). If that ever bites, reset this to nil
  // in clearMirroredWorkoutSession(_:) rather than switching to a relative timestamp.
  private var lastEmittedSampleSentAtMs: Double?

  public func definition() -> ModuleDefinition {
    Name("WatchConnectivity")

    Events("onWatchHr", "onWatchActiveKcal", "onReachabilityChange", "onWatchSessionState", "onWatchCompanionStateChange", "onWatchAppState", "onWatchControlRequest", "onWatchRideProof", "onWatchRideAccess")

    // Per WWDC23 session 10023: register the mirroring handler on every app
    // launch (foreground or background) so HealthKit can hand us the primary
    // session that the Watch created. Without this, `startMirroringToCompanionDevice`
    // on the Watch has nothing to mirror to.
    OnCreate {
      wcLog("[WC-iPhone] OnCreate: registering workoutSessionMirroringStartHandler")
      self.healthStore.workoutSessionMirroringStartHandler = { mirroredSession in
        wcLog("[WC-iPhone] workoutSessionMirroringStartHandler fired state=\(mirroredSession.state.rawValue) type=\(mirroredSession.type.rawValue)")
        self.attachMirroredWorkoutSession(mirroredSession)
      }
    }

    AsyncFunction("activate") { (promise: Promise) in
      wcLog("[WC-iPhone] activate() called")
      guard WCSession.isSupported() else {
        wcLog("[WC-iPhone] activate: WCSession not supported")
        promise.reject("ERR_NOT_SUPPORTED", "WatchConnectivity is not supported on this device")
        return
      }
      let session = WCSession.default
      // Register the delegate unconditionally. When the session is already
      // `.activated` at the first activate() call, the early return below used to
      // skip this — so `sessionReachabilityDidChange` / `sessionWatchStateDidChange`
      // never fired and the iPhone never saw the Watch app open/close (status stuck).
      // Setting the delegate on an already-activated session is safe and idempotent.
      session.delegate = self.sessionDelegate
      wcLog("[WC-iPhone] activate: state=\(session.activationState.rawValue) paired=\(session.isPaired) installed=\(session.isWatchAppInstalled) reachable=\(session.isReachable)")
      if session.activationState == .activated {
        self.emitReachability(session.isReachable)
        self.emitCompanionState(session)
        promise.resolve()
        return
      }
      var shouldActivate = false
      self.stateQueue.sync {
        shouldActivate = self.activationPromises.isEmpty
        self.activationPromises.append(promise)
      }
      if !shouldActivate {
        wcLog("[WC-iPhone] activate: joining in-flight activation")
        return
      }
      session.delegate = self.sessionDelegate
      session.activate()
    }

    AsyncFunction("requestRide") { (operation: String, attemptId: String, rideId: String, rideElapsedMs: Double?, promise: Promise) in
      let session = WCSession.default
      guard WCSession.isSupported(), session.activationState == .activated else {
        promise.resolve(["status": "unreachable"])
        return
      }
      guard session.isPaired, session.isWatchAppInstalled else {
        promise.resolve(["status": "unavailable"])
        return
      }
      guard session.isReachable else {
        promise.resolve(["status": "unreachable"])
        return
      }
      if operation == "active" {
        wcLog("[WC-iPhone] phone ride committed attempt=\(attemptId)")
        self.stateQueue.sync {
          if self.activeAttemptId != attemptId {
            self.lastEmittedSampleSentAtMs = nil
          }
          self.activeAttemptId = attemptId
        }
      }
      var message: [String: Any] = [
        "rideProtocol": 1, "rideOp": operation, "attemptId": attemptId, "rideId": rideId,
      ]
      if let rideElapsedMs { message["rideElapsedMs"] = rideElapsedMs }
      wcLog("[WC-iPhone] ride \(operation) attempt=\(attemptId)")
      session.sendMessage(message, replyHandler: { reply in
        if reply["rideProtocol"] as? Int == 1 {
          promise.resolve(reply)
        } else {
          promise.resolve(["status": "unsupported"])
        }
      }, errorHandler: { error in
        wcLog("[WC-iPhone] ride \(operation) delivery failed: \(error.localizedDescription)")
        promise.resolve(["status": "unreachable"])
      })
    }

    AsyncFunction("controlRide") { (command: String, attemptId: String) in
      self.sendScopedCommand(command, attemptId: attemptId)
    }

    // Forwards a pause to the Watch. The Watch owns the HKWorkoutSession, so only it
    // can pause it — pausing stops its system workout timer and HR collection.
    AsyncFunction("pauseMirroredWorkout") { (promise: Promise) in
      wcLog("[WC-iPhone] pauseMirroredWorkout() called")
      if let attemptId = self.stateQueue.sync(execute: { self.activeAttemptId }) {
        self.sendScopedCommand(WatchCommand.pause, attemptId: attemptId)
      }
      promise.resolve()
    }

    AsyncFunction("resumeMirroredWorkout") { (promise: Promise) in
      wcLog("[WC-iPhone] resumeMirroredWorkout() called")
      if let attemptId = self.stateQueue.sync(execute: { self.activeAttemptId }) {
        self.sendScopedCommand(WatchCommand.resume, attemptId: attemptId)
      }
      promise.resolve()
    }
  }

  fileprivate func resolveActivation(with error: Error?) {
    wcLog("[WC-iPhone] resolveActivation: error=\(error?.localizedDescription ?? "nil") state=\(WCSession.default.activationState.rawValue) reachable=\(WCSession.default.isReachable)")
    var promises: [Promise] = []
    stateQueue.sync {
      promises = activationPromises
      activationPromises = []
    }
    if let err = error {
      promises.forEach { $0.reject("ERR_ACTIVATION_FAILED", err.localizedDescription) }
    } else {
      emitReachability(WCSession.default.isReachable)
      emitCompanionState(WCSession.default)
      promises.forEach { $0.resolve() }
    }
  }

  // ── stateQueue-guarded accessors ────────────────────────────────────────────

  // Wall clock stamp that orders iPhone -> Watch commands. Taken when the intent is formed,
  // never when the payload finally goes out: the Watch is reached over two transports
  // (sendMessage while reachable, transferUserInfo queued while not), so arrival order is
  // not intent order, and the Watch resolves that by this stamp.
  fileprivate static func nowMs() -> Double {
    Date().timeIntervalSince1970 * 1000
  }

  // De-dup the ~1 Hz HR/kcal fan-out. The Watch sends an identical payload over three
  // transports, each carrying the same sentAtMs; emit a given sentAtMs once and ignore
  // any that is not strictly newer than the last emitted (a duplicate from another
  // transport, or a stale applicationContext coalesce). A missing sentAtMs can't be
  // de-duped, so it passes through.
  fileprivate func shouldEmitSample(sentAtMs: Double?, attemptId: String) -> Bool {
    return stateQueue.sync {
      guard activeAttemptId == attemptId, let sentAtMs else { return false }
      if let last = lastEmittedSampleSentAtMs, sentAtMs <= last {
        return false
      }
      lastEmittedSampleSentAtMs = sentAtMs
      return true
    }
  }

  private func sendScopedCommand(_ command: String, attemptId: String) {
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    if command == WatchCommand.stop {
      stateQueue.sync {
        if activeAttemptId == attemptId {
          activeAttemptId = nil
        }
      }
    }
    let payload: [String: Any] = [
      PayloadKey.command: command, PayloadKey.sentAtMs: Self.nowMs(), PayloadKey.attemptId: attemptId,
    ]
    if session.isReachable {
      session.sendMessage(payload, replyHandler: nil) { _ in
        session.transferUserInfo(payload)
      }
    } else {
      session.transferUserInfo(payload)
    }
    wcLog("[WC-iPhone] ride \(command) attempt=\(attemptId)")
  }

  fileprivate func emitHr(_ hr: Int, attemptId: String) {
    sendEvent("onWatchHr", ["hr": hr, "attemptId": attemptId])
  }

  fileprivate func emitActiveKcal(_ kcal: Double, attemptId: String) {
    sendEvent("onWatchActiveKcal", ["activeKcal": kcal, "attemptId": attemptId])
  }

  fileprivate func emitRideObservation(_ message: [String: Any]) {
    if let attemptId = message["rideProof"] as? String {
      wcLog("[WC-iPhone] first BPM proof attempt=\(attemptId)")
      sendEvent("onWatchRideProof", ["attemptId": attemptId])
    }
    if let status = message["rideAccess"] as? String {
      sendEvent("onWatchRideAccess", ["status": status])
    }
  }

  fileprivate func ownsAttempt(_ attemptId: String) -> Bool {
    stateQueue.sync { activeAttemptId == attemptId }
  }

  fileprivate func emitReachability(_ reachable: Bool) {
    let session = WCSession.default
    sendEvent("onReachabilityChange", [
      "reachable": reachable,
      "activationState": session.activationState.rawValue,
      "paired": session.isPaired,
      "installed": session.isWatchAppInstalled,
    ])
  }

  // Stable companion presence — paired + Watch app installed — independent of
  // `isReachable`, which drops whenever the Watch screen dims. This drives the
  // iPhone's idle ⇄ unavailable status; reachability must not.
  fileprivate func emitCompanionState(_ session: WCSession) {
    let available = session.isPaired && session.isWatchAppInstalled
    wcLog("[WC-iPhone] emitCompanionState available=\(available) paired=\(session.isPaired) installed=\(session.isWatchAppInstalled) activationState=\(session.activationState.rawValue) reachable=\(session.isReachable)")
    sendEvent("onWatchCompanionStateChange", [
      "available": available,
      "paired": session.isPaired,
      "installed": session.isWatchAppInstalled,
      "activationState": session.activationState.rawValue,
      "reachable": session.isReachable,
    ])
  }

  fileprivate func emitSessionState(_ state: String, sentAtMs: Double, attemptId: String? = nil, reason: String? = nil) {
    var payload: [String: Any] = ["state": state, "sentAtMs": sentAtMs]
    if let attemptId { payload["attemptId"] = attemptId }
    if let reason { payload["reason"] = reason }
    sendEvent("onWatchSessionState", payload)
  }

  fileprivate func emitWatchAppState(_ state: String) {
    wcLog("[WC-iPhone] emitWatchAppState state=\(state)")
    sendEvent("onWatchAppState", ["state": state])
  }

  // A ride-control request initiated on the Watch. The iPhone owns the ride, so JS
  // runs the same training action a phone tap would (which in turn pauses/ends the
  // Watch's own session via the existing iPhone→Watch command path).
  fileprivate func emitWatchControlRequest(_ action: String, sentAtMs: Double?, attemptId: String?) {
    guard let attemptId, ownsAttempt(attemptId) else { return }
    wcLog("[WC-iPhone] emitWatchControlRequest action=\(action)")
    var payload: [String: Any] = ["action": action, "attemptId": attemptId]
    if let sentAtMs {
      payload[PayloadKey.sentAtMs] = sentAtMs
    }
    sendEvent("onWatchControlRequest", payload)
  }

  fileprivate func attachMirroredWorkoutSession(_ session: HKWorkoutSession) {
    wcLog("[WC-iPhone] attachMirroredWorkoutSession state=\(session.state.rawValue) type=\(session.type.rawValue)")

    session.delegate = sessionDelegate

    // Swap the stored session atomically and detach the previous one outside the lock.
    let previous: HKWorkoutSession? = stateQueue.sync {
      let old = mirroredSession
      mirroredSession = session
      return old
    }
    if let previous, previous !== session {
      previous.delegate = nil
    }

    if session.state == .running {
      emitSessionState(PayloadKeySessionState.started, sentAtMs: Date().timeIntervalSince1970 * 1000)
    }
  }

  // Compare-and-clear. A stale .ended/.failed callback from a session that
  // attachMirroredWorkoutSession() has since superseded must NOT detach the session swapped
  // in after it — only forget the stored session when it is the one this callback reports on.
  // The callback's own (ending) session is always detached, idempotently.
  fileprivate func clearMirroredWorkoutSession(_ session: HKWorkoutSession) {
    stateQueue.sync {
      if mirroredSession === session {
        mirroredSession = nil
      }
    }
    session.delegate = nil
  }
}

fileprivate enum PayloadKeySessionState {
  static let started = "started"
  static let ended = "ended"
  static let failed = "failed"
}

fileprivate struct MirroredWorkoutPayload: Decodable {
  let hr: Int?
  let activeKcal: Double?
  // Same wall-clock stamp the Watch puts on every transport's copy of a sample; used
  // to de-dup the fan-out across sendMessage / mirrored session / applicationContext.
  let sentAtMs: Double?
  let attemptId: String?
}

private class SessionDelegateProxy: NSObject, WCSessionDelegate, HKWorkoutSessionDelegate {
  weak var module: WatchConnectivityModule?

  init(module: WatchConnectivityModule) {
    self.module = module
    super.init()
  }

  func session(
    _ session: WCSession,
    activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {
    module?.resolveActivation(with: error)
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    wcLog("[WC-iPhone] didReceiveMessage keys=\(Array(message.keys))")
    module?.emitRideObservation(message)
    emitSampleIfNew(
      hr: message[PayloadKey.heartRate] as? NSNumber,
      kcal: message[PayloadKey.activeKcal] as? NSNumber,
      sentAtMs: (message[PayloadKey.sentAtMs] as? NSNumber)?.doubleValue,
      attemptId: message[PayloadKey.attemptId] as? String,
      source: "message"
    )
    if let state = message[PayloadKey.sessionState] as? String,
       let sentAtMs = message[PayloadKey.sentAtMs] as? NSNumber {
      wcLog("[WC-iPhone] didReceiveMessage sessionState=\(state)")
      module?.emitSessionState(state, sentAtMs: sentAtMs.doubleValue,
                               attemptId: message[PayloadKey.attemptId] as? String, reason: message["reason"] as? String)
    }
    if let watchAppState = message["watchAppState"] as? String {
      module?.emitWatchAppState(watchAppState)
    }
    if let control = message[PayloadKey.watchControl] as? String {
      wcLog("[WC-iPhone] didReceiveMessage watchControl=\(control)")
      let sentAtMs = (message[PayloadKey.sentAtMs] as? NSNumber)?.doubleValue
      module?.emitWatchControlRequest(control, sentAtMs: sentAtMs, attemptId: message[PayloadKey.attemptId] as? String)
    }
  }

  func session(
    _ session: WCSession,
    didReceiveMessage message: [String: Any],
    replyHandler: @escaping ([String: Any]) -> Void
  ) {
    guard let probeId = message["connectionProbe"] as? String else {
      replyHandler([:])
      return
    }
    let reachable = session.isReachable
    wcLog("[WC-iPhone] connection probe received id=\(probeId) reachable=\(reachable)")
    replyHandler(["connectionProbe": probeId, "reachable": reachable])
  }

  // Control requests queued by the Watch via `transferUserInfo` when it was unreachable
  // (e.g. the iPhone app was backgrounded) arrive here on the next wake — FIFO, guaranteed.
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    wcLog("[WC-iPhone] didReceiveUserInfo keys=\(Array(userInfo.keys))")
    if let control = userInfo[PayloadKey.watchControl] as? String {
      wcLog("[WC-iPhone] didReceiveUserInfo watchControl=\(control)")
      let sentAtMs = (userInfo[PayloadKey.sentAtMs] as? NSNumber)?.doubleValue
      module?.emitWatchControlRequest(control, sentAtMs: sentAtMs, attemptId: userInfo[PayloadKey.attemptId] as? String)
    }
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    wcLog("[WC-iPhone] didReceiveApplicationContext keys=\(Array(applicationContext.keys))")
    emitSampleIfNew(
      hr: applicationContext[PayloadKey.heartRate] as? NSNumber,
      kcal: applicationContext[PayloadKey.activeKcal] as? NSNumber,
      sentAtMs: (applicationContext[PayloadKey.sentAtMs] as? NSNumber)?.doubleValue,
      attemptId: applicationContext[PayloadKey.attemptId] as? String,
      source: "applicationContext"
    )
    if let state = applicationContext[PayloadKey.sessionState] as? String,
       let sentAtMs = applicationContext[PayloadKey.sentAtMs] as? NSNumber {
      wcLog("[WC-iPhone] didReceiveApplicationContext sessionState=\(state)")
      module?.emitSessionState(state, sentAtMs: sentAtMs.doubleValue,
                               attemptId: applicationContext[PayloadKey.attemptId] as? String,
                               reason: applicationContext["reason"] as? String)
    }
    if let watchAppState = applicationContext["watchAppState"] as? String {
      module?.emitWatchAppState(watchAppState)
    }
  }

  func sessionReachabilityDidChange(_ session: WCSession) {
    wcLog("[WC-iPhone] sessionReachabilityDidChange reachable=\(session.isReachable)")
    module?.emitReachability(session.isReachable)
  }

  // Fires when the Watch is paired/unpaired or the companion app is
  // installed/removed — the events that actually change availability.
  func sessionWatchStateDidChange(_ session: WCSession) {
    wcLog("[WC-iPhone] sessionWatchStateDidChange paired=\(session.isPaired) installed=\(session.isWatchAppInstalled)")
    module?.emitCompanionState(session)
  }

  func workoutSession(
    _ workoutSession: HKWorkoutSession,
    didChangeTo toState: HKWorkoutSessionState,
    from fromState: HKWorkoutSessionState,
    date: Date
  ) {
    wcLog("[WC-iPhone] mirrored workoutSession didChangeTo \(toState.rawValue) from \(fromState.rawValue)")
    switch toState {
    case .running:
      module?.emitSessionState(PayloadKeySessionState.started, sentAtMs: date.timeIntervalSince1970 * 1000)
    case .ended:
      module?.emitSessionState(PayloadKeySessionState.ended, sentAtMs: date.timeIntervalSince1970 * 1000)
      module?.clearMirroredWorkoutSession(workoutSession)
    default:
      break
    }
  }

  func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
    wcLog("[WC-iPhone] mirrored workoutSession didFailWithError: \(error.localizedDescription)")
    module?.emitSessionState(PayloadKeySessionState.failed, sentAtMs: Date().timeIntervalSince1970 * 1000)
    module?.clearMirroredWorkoutSession(workoutSession)
  }

  func workoutSession(_ workoutSession: HKWorkoutSession, didReceiveDataFromRemoteWorkoutSession data: [Data]) {
    for entry in data {
      guard let payload = try? JSONDecoder().decode(MirroredWorkoutPayload.self, from: entry),
            let attemptId = payload.attemptId, module?.ownsAttempt(attemptId) == true else {
        continue
      }
      guard module?.shouldEmitSample(sentAtMs: payload.sentAtMs, attemptId: attemptId) ?? false else {
        wcLog("[WC-iPhone] mirrored sample sentAtMs=\(payload.sentAtMs.map { String($0) } ?? "nil") — duplicate, skipping")
        continue
      }
      if let hr = payload.hr {
        module?.emitHr(hr, attemptId: attemptId)
      }
      if let kcal = payload.activeKcal {
        module?.emitActiveKcal(kcal, attemptId: attemptId)
      }
    }
  }

  // De-dup gate shared by the sendMessage and applicationContext receive paths: emit a
  // sample only when its sentAtMs is newer than the last emitted (across all transports).
  // A payload with neither hr nor kcal is not a sample and is ignored here.
  private func emitSampleIfNew(hr: NSNumber?, kcal: NSNumber?, sentAtMs: Double?, attemptId: String?, source: String) {
    guard hr != nil || kcal != nil, let attemptId, module?.ownsAttempt(attemptId) == true else { return }
    guard module?.shouldEmitSample(sentAtMs: sentAtMs, attemptId: attemptId) ?? false else {
      wcLog("[WC-iPhone] \(source) sample sentAtMs=\(sentAtMs.map { String($0) } ?? "nil") — duplicate, skipping")
      return
    }
    if let hr {
      module?.emitHr(hr.intValue, attemptId: attemptId)
    }
    if let kcal {
      module?.emitActiveKcal(kcal.doubleValue, attemptId: attemptId)
    }
  }
}
