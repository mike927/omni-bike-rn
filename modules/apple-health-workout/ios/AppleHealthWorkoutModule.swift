import ExpoModulesCore
import HealthKit

// Documents/health.log keeps HealthKit access snapshots across launches (unlike wc.log, which
// restarts every launch), so a grant that changes between two launches stays visible.
// `npm run watch:diagnose` copies it from the iPhone. It is a deliberate exception to the
// dev-only rule in src/services/diagnostics/appleHealthDiagnostics.ts: the grant reset only shows
// on Release installs. It holds permission states only, never health values, and is excluded
// from device backups.
fileprivate enum HealthFileLog {
  private static let maxBytes = 256 * 1024
  private static let queue = DispatchQueue(label: "app.omnibike.healthlog")
  private static let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("health.log")
  private static let formatter: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
  }()

  // `at` is when the state was observed, which can precede the write by a HealthKit callback.
  static func write(_ line: String, at observed: Date = Date()) {
    queue.async {
      guard let data = "[\(formatter.string(from: observed))] \(line)\n".data(using: .utf8) else { return }
      trimIfNeeded()
      do {
        if FileManager.default.fileExists(atPath: url.path) {
          let handle = try FileHandle(forWritingTo: url)
          defer { try? handle.close() }
          try handle.seekToEnd()
          try handle.write(contentsOf: data)
        } else {
          try data.write(to: url)
        }
        excludeFromBackup()
      } catch {
        NSLog("[HK-iPhone] health.log write failed: %@", error.localizedDescription)
      }
    }
  }

  // Keeps the newest half at a line boundary, so the previous launch survives a rollover.
  private static func trimIfNeeded() {
    let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    guard size > maxBytes, let contents = try? Data(contentsOf: url) else { return }
    let tail = contents.suffix(maxBytes / 2)
    guard let newline = tail.firstIndex(of: UInt8(ascii: "\n")) else { return }
    try? tail[tail.index(after: newline)...].write(to: url, options: .atomic)
    excludeFromBackup()
  }

  private static func excludeFromBackup() {
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var target = url
    try? target.setResourceValues(values)
  }
}

public class AppleHealthWorkoutModule: Module {
  private let healthStore = HKHealthStore()
  private var writeTypes: Set<HKSampleType> {
    [
      HKObjectType.workoutType(),
      HKQuantityType(.activeEnergyBurned),
      HKQuantityType(.basalEnergyBurned),
      HKQuantityType(.distanceCycling),
      HKQuantityType(.heartRate),
      HKQuantityType(.cyclingPower),
      HKQuantityType(.cyclingCadence),
      HKQuantityType(.cyclingSpeed),
    ]
  }
  private var readTypes: Set<HKObjectType> {
    [
      HKQuantityType(.basalEnergyBurned),
      HKCharacteristicType(.biologicalSex),
      HKCharacteristicType(.dateOfBirth),
      HKQuantityType(.bodyMass),
      HKQuantityType(.height),
    ]
  }
  private let isoFormatter: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
  }()
  private let isoFormatterNoFrac: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime]
    return f
  }()

  // One line per snapshot: why it was taken, whether iOS would show the permission sheet
  // (shouldRequest) or considers every type answered (unnecessary), and each write status.
  private func logAccess(_ reason: String) {
    let observed = Date()
    guard HKHealthStore.isHealthDataAvailable() else {
      HealthFileLog.write("[HK-iPhone] access reason=\(reason) request=unavailable", at: observed)
      return
    }
    let statuses = writeTypes
      .map { "\(Self.shortName($0))=\(Self.statusName(self.healthStore.authorizationStatus(for: $0)))" }
      .sorted()
      .joined(separator: " ")
    healthStore.getRequestStatusForAuthorization(toShare: writeTypes, read: readTypes) { status, error in
      let request = error == nil ? Self.requestName(status) : "error"
      HealthFileLog.write("[HK-iPhone] access reason=\(reason) request=\(request) \(statuses)", at: observed)
    }
  }

  private static func shortName(_ type: HKSampleType) -> String {
    type is HKWorkoutType ? "Workout" : type.identifier.replacingOccurrences(of: "HKQuantityTypeIdentifier", with: "")
  }

  private static func statusName(_ status: HKAuthorizationStatus) -> String {
    switch status {
    case .sharingAuthorized: return "authorized"
    case .sharingDenied: return "denied"
    case .notDetermined: return "notDetermined"
    @unknown default: return "unknown"
    }
  }

  private static func requestName(_ status: HKAuthorizationRequestStatus) -> String {
    switch status {
    case .shouldRequest: return "shouldRequest"
    case .unnecessary: return "unnecessary"
    case .unknown: return "unknown"
    @unknown default: return "unknown"
    }
  }

  public func definition() -> ModuleDefinition {
    Name("AppleHealthWorkout")

    OnCreate {
      HealthFileLog.write("[HK-iPhone] launch")
      self.logAccess("launch")
    }

    OnAppBecomesActive {
      self.logAccess("active")
    }

    AsyncFunction("getBiologicalSex") { () throws -> String? in
      switch try self.healthStore.biologicalSex().biologicalSex {
      case .male: return "male"
      case .female: return "female"
      default: return nil
      }
    }

    AsyncFunction("getDateOfBirth") { () throws -> String? in
      let components = try self.healthStore.dateOfBirthComponents()
      guard let year = components.year, let month = components.month, let day = components.day else {
        return nil
      }
      return String(format: "%04d-%02d-%02d", year, month, day)
    }

    AsyncFunction("getLatestWeightKg") { (promise: Promise) in
      self.queryLatestQuantity(.bodyMass, unit: .gramUnit(with: .kilo), promise: promise)
    }

    AsyncFunction("getLatestHeightCm") { (promise: Promise) in
      self.queryLatestQuantity(.height, unit: .meterUnit(with: .centi), promise: promise)
    }

    Function("getWriteAuthorizationStatus") { () -> [String: Int] in
      Dictionary(uniqueKeysWithValues: self.writeTypes.map { type in
        (type.identifier, self.healthStore.authorizationStatus(for: type).rawValue)
      })
    }

    AsyncFunction("requestHealthKitAuthorization") { (promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable() else {
        promise.reject("ERR_HEALTH_UNAVAILABLE", "Health data is not available on this device")
        return
      }

      self.logAccess("before-request")
      self.healthStore.requestAuthorization(toShare: self.writeTypes, read: self.readTypes) { success, error in
        HealthFileLog.write("[HK-iPhone] request completed success=\(success) error=\(error?.localizedDescription ?? "nil")")
        self.logAccess("after-request")
        if let error {
          promise.reject("ERR_AUTH_FAILED", error.localizedDescription)
          return
        }
        guard success else {
          promise.reject("ERR_AUTH_FAILED", "HealthKit reported authorization failure without error")
          return
        }
        promise.resolve(nil)
      }
    }

    // Sums `basalEnergyBurned` samples over the workout interval, filtering out
    // this app's own prior writes so a re-export of the same session doesn't
    // read back the basal sample we attached on the previous save and compound
    // it into the next Total.
    AsyncFunction("queryBasalEnergyKcal") { (options: [String: Any], promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable() else {
        promise.reject("ERR_HEALTH_UNAVAILABLE", "Health data is not available on this device")
        return
      }
      guard
        let startString = options["startDate"] as? String,
        let endString = options["endDate"] as? String,
        let startDate = self.parseDate(startString),
        let endDate = self.parseDate(endString)
      else {
        promise.reject("ERR_INVALID_DATES", "startDate/endDate must be ISO-8601 strings")
        return
      }

      let basalType = HKQuantityType(.basalEnergyBurned)
      // Basal samples are interval-based (multi-minute buckets), so strict
      // bounds would drop any sample that straddles the workout start/end
      // and under-count to zero. Default (non-strict) predicate picks up
      // overlapping samples; we then pro-rate each by the fraction of its
      // interval that actually falls inside the workout window rather than
      // summing the full value (HKStatisticsQuery .cumulativeSum would do
      // the latter and over-count).
      let timePredicate = HKQuery.predicateForSamples(withStart: startDate, end: endDate, options: [])
      let notFromSelf = NSCompoundPredicate(
        notPredicateWithSubpredicate: HKQuery.predicateForObjects(from: [HKSource.default()])
      )
      let combined = NSCompoundPredicate(andPredicateWithSubpredicates: [timePredicate, notFromSelf])

      let query = HKSampleQuery(
        sampleType: basalType,
        predicate: combined,
        limit: HKObjectQueryNoLimit,
        sortDescriptors: nil
      ) { _, samples, error in
        if let error {
          promise.reject("ERR_QUERY_FAILED", error.localizedDescription)
          return
        }
        guard let quantitySamples = samples as? [HKQuantitySample] else {
          promise.resolve(0.0)
          return
        }
        var totalKcal: Double = 0
        for sample in quantitySamples {
          let sampleDuration = sample.endDate.timeIntervalSince(sample.startDate)
          guard sampleDuration > 0 else { continue }
          let overlapStart = max(sample.startDate, startDate)
          let overlapEnd = min(sample.endDate, endDate)
          let overlapDuration = overlapEnd.timeIntervalSince(overlapStart)
          guard overlapDuration > 0 else { continue }
          let fraction = min(overlapDuration / sampleDuration, 1.0)
          let sampleKcal = sample.quantity.doubleValue(for: .kilocalorie())
          totalKcal += sampleKcal * fraction
        }
        promise.resolve(totalKcal)
      }
      self.healthStore.execute(query)
    }

    AsyncFunction("saveCyclingWorkout") { (options: [String: Any], promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable() else {
        promise.reject("ERR_HEALTH_UNAVAILABLE", "Health data is not available on this device")
        return
      }

      guard
        let startString = options["startDate"] as? String,
        let endString = options["endDate"] as? String,
        let startDate = self.parseDate(startString),
        let endDate = self.parseDate(endString)
      else {
        promise.reject("ERR_INVALID_DATES", "startDate/endDate must be ISO-8601 strings")
        return
      }

      let activeEnergyKcal = (options["activeEnergyKcal"] as? NSNumber)?.doubleValue ?? 0
      let basalEnergyKcal = (options["basalEnergyKcal"] as? NSNumber)?.doubleValue ?? 0
      let totalDistanceMeters = (options["totalDistanceMeters"] as? NSNumber)?.doubleValue ?? 0
      let rawHrSamples = options["heartRateSamples"] as? [[String: Any]] ?? []
      let rawPowerSamples = options["cyclingPowerSamples"] as? [[String: Any]] ?? []
      let rawCadenceSamples = options["cyclingCadenceSamples"] as? [[String: Any]] ?? []
      let rawSpeedSamples = options["cyclingSpeedSamples"] as? [[String: Any]] ?? []
      let rawWorkoutEvents = options["workoutEvents"] as? [[String: Any]] ?? []

      let configuration = HKWorkoutConfiguration()
      configuration.activityType = .cycling
      configuration.locationType = .indoor

      let builder = HKWorkoutBuilder(
        healthStore: self.healthStore,
        configuration: configuration,
        device: .local()
      )
      builder.addMetadata([HKMetadataKeyIndoorWorkout: true]) { success, error in
        if let error {
          NSLog("[AppleHealthWorkoutModule] addMetadata failed: %@", error.localizedDescription)
          return
        }
        if !success {
          NSLog("[AppleHealthWorkoutModule] addMetadata reported failure without error")
        }
      }

      builder.beginCollection(withStart: startDate) { success, error in
        if let error {
          promise.reject("ERR_BEGIN_FAILED", error.localizedDescription)
          return
        }
        guard success else {
          promise.reject("ERR_BEGIN_FAILED", "HealthKit reported beginCollection failure without error")
          return
        }

        var samplesToAdd: [HKSample] = []

        if activeEnergyKcal > 0 {
          let activeEnergyQuantity = HKQuantity(unit: .kilocalorie(), doubleValue: activeEnergyKcal)
          samplesToAdd.append(HKCumulativeQuantitySample(
            type: HKQuantityType(.activeEnergyBurned),
            quantity: activeEnergyQuantity,
            start: startDate,
            end: endDate
          ))
        }

        // Omit when 0 so Apple Fitness falls back to Active == Total (pre-split behavior).
        if basalEnergyKcal > 0 {
          let basalEnergyQuantity = HKQuantity(unit: .kilocalorie(), doubleValue: basalEnergyKcal)
          samplesToAdd.append(HKCumulativeQuantitySample(
            type: HKQuantityType(.basalEnergyBurned),
            quantity: basalEnergyQuantity,
            start: startDate,
            end: endDate
          ))
        }

        if totalDistanceMeters > 0 {
          let distanceQuantity = HKQuantity(unit: .meter(), doubleValue: totalDistanceMeters)
          samplesToAdd.append(HKCumulativeQuantitySample(
            type: HKQuantityType(.distanceCycling),
            quantity: distanceQuantity,
            start: startDate,
            end: endDate
          ))
        }

        // Heart rate uses `bpm` key and requires strictly positive values
        // (bpm == 0 is nonsensical and treated as "no reading"). The three
        // cycling-metric arrays use a generic `value` key and accept 0 as a
        // meaningful "not pedaling" sample. Units are documented on the JS side.
        samplesToAdd.append(contentsOf: self.buildQuantitySamples(
          from: rawHrSamples,
          valueKey: "bpm",
          type: HKQuantityType(.heartRate),
          unit: HKUnit(from: "count/min"),
          requirePositive: true,
          rangeStart: startDate,
          rangeEnd: endDate
        ))
        samplesToAdd.append(contentsOf: self.buildQuantitySamples(
          from: rawPowerSamples,
          valueKey: "value",
          type: HKQuantityType(.cyclingPower),
          unit: .watt(),
          requirePositive: false,
          rangeStart: startDate,
          rangeEnd: endDate
        ))
        samplesToAdd.append(contentsOf: self.buildQuantitySamples(
          from: rawCadenceSamples,
          valueKey: "value",
          type: HKQuantityType(.cyclingCadence),
          unit: HKUnit.count().unitDivided(by: .minute()),
          requirePositive: false,
          rangeStart: startDate,
          rangeEnd: endDate
        ))
        samplesToAdd.append(contentsOf: self.buildQuantitySamples(
          from: rawSpeedSamples,
          valueKey: "value",
          type: HKQuantityType(.cyclingSpeed),
          unit: HKUnit.meter().unitDivided(by: .second()),
          requirePositive: false,
          rangeStart: startDate,
          rangeEnd: endDate
        ))

        // Pause / resume events are what make HealthKit report the ride's active
        // duration instead of its wall-clock span: HKWorkoutBuilder excludes the
        // interval between a pause and the next resume from the workout's
        // elapsed time. They must be added before endCollection.
        let workoutEvents = self.buildWorkoutEvents(
          from: rawWorkoutEvents,
          rangeStart: startDate,
          rangeEnd: endDate
        )

        let finalize: () -> Void = {
          builder.endCollection(withEnd: endDate) { success, error in
            if let error {
              promise.reject("ERR_END_FAILED", error.localizedDescription)
              return
            }
            guard success else {
              promise.reject("ERR_END_FAILED", "HealthKit reported endCollection failure without error")
              return
            }
            builder.finishWorkout { workout, error in
              if let error {
                promise.reject("ERR_SAVE_FAILED", error.localizedDescription)
                return
              }
              guard let workout else {
                promise.reject("ERR_SAVE_FAILED", "HealthKit returned no workout")
                return
              }
              promise.resolve(workout.uuid.uuidString)
            }
          }
        }

        let addEventsThenFinalize: () -> Void = {
          guard !workoutEvents.isEmpty else {
            finalize()
            return
          }

          // Deliberately log and carry on rather than fail the save. Losing the
          // events costs the ride the duration correction this change adds,
          // which is the wrong duration every paused ride already exported
          // before it. Rejecting here would instead cost the user the whole
          // ride, samples and all, on a path that used to succeed, and nothing
          // the app can retry would make HealthKit accept an array it just
          // refused. A workout with a wrong duration beats no workout. This is
          // how addMetadata above treats enrichment too. Samples stay fail
          // loud: they are the ride, not a correction to it.
          builder.addWorkoutEvents(workoutEvents) { success, error in
            if let error {
              NSLog(
                "[AppleHealthWorkoutModule] addWorkoutEvents failed, saving the ride without its pause events: %@",
                error.localizedDescription
              )
            } else if !success {
              NSLog(
                "[AppleHealthWorkoutModule] addWorkoutEvents reported failure without error, saving the ride without its pause events"
              )
            }
            finalize()
          }
        }

        if samplesToAdd.isEmpty {
          addEventsThenFinalize()
          return
        }

        builder.add(samplesToAdd) { success, error in
          if let error {
            promise.reject("ERR_ADD_SAMPLES_FAILED", error.localizedDescription)
            return
          }
          guard success else {
            promise.reject("ERR_ADD_SAMPLES_FAILED", "HealthKit reported add samples failure without error")
            return
          }
          addEventsThenFinalize()
        }
      }
    }
  }

  private func queryLatestQuantity(_ identifier: HKQuantityTypeIdentifier, unit: HKUnit, promise: Promise) {
    let query = HKSampleQuery(
      sampleType: HKQuantityType(identifier),
      predicate: nil,
      limit: 1,
      sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]
    ) { _, samples, error in
      if let error {
        promise.reject("ERR_PROFILE_QUERY_FAILED", error.localizedDescription)
        return
      }
      guard let sample = samples?.first as? HKQuantitySample else {
        promise.resolve(nil)
        return
      }
      promise.resolve(sample.quantity.doubleValue(for: unit))
    }
    healthStore.execute(query)
  }

  private func buildWorkoutEvents(
    from rawEvents: [[String: Any]],
    rangeStart: Date,
    rangeEnd: Date
  ) -> [HKWorkoutEvent] {
    return rawEvents.compactMap { rawEvent in
      guard
        let rawType = rawEvent["type"] as? String,
        let timestampMs = (rawEvent["timestampMs"] as? NSNumber)?.doubleValue,
        timestampMs.isFinite
      else { return nil }

      let eventType: HKWorkoutEventType
      switch rawType {
      case "pause": eventType = .pause
      case "resume": eventType = .resume
      default: return nil
      }

      let date = Date(timeIntervalSince1970: timestampMs / 1000)
      // HealthKit rejects an event outside the workout's own interval, which
      // would fail the whole save. The JS side already clamps; this is the
      // same guard the sample builder applies, for the same reason.
      guard date >= rangeStart && date <= rangeEnd else { return nil }

      return HKWorkoutEvent(
        type: eventType,
        dateInterval: DateInterval(start: date, duration: 0),
        metadata: nil
      )
    }
  }

  private func buildQuantitySamples(
    from rawSamples: [[String: Any]],
    valueKey: String,
    type: HKQuantityType,
    unit: HKUnit,
    requirePositive: Bool,
    rangeStart: Date,
    rangeEnd: Date
  ) -> [HKQuantitySample] {
    return rawSamples.compactMap { sample in
      guard
        let value = (sample[valueKey] as? NSNumber)?.doubleValue,
        value.isFinite,
        (requirePositive ? value > 0 : value >= 0),
        let timestampMs = (sample["timestampMs"] as? NSNumber)?.doubleValue
      else { return nil }
      let date = Date(timeIntervalSince1970: timestampMs / 1000)
      guard date >= rangeStart && date <= rangeEnd else { return nil }
      let quantity = HKQuantity(unit: unit, doubleValue: value)
      return HKQuantitySample(type: type, quantity: quantity, start: date, end: date)
    }
  }

  private func parseDate(_ s: String) -> Date? {
    isoFormatter.date(from: s) ?? isoFormatterNoFrac.date(from: s)
  }
}
