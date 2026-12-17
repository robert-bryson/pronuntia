import Foundation

private final class FakeVault: Vault {
    private let mutex = NSLock()
    private var records: [Provider: Credential] = [:]
    func load(_ provider: Provider) throws -> Credential {
        mutex.lock()
        defer { mutex.unlock() }
        guard let value = records[provider] else { throw Failure.missing }
        return value
    }
    func save(_ item: Credential, for provider: Provider, replacing revision: String? = nil) throws {
        mutex.lock()
        defer { mutex.unlock() }
        try item.validate(provider)
        guard records[provider]?.revision == revision else { throw Failure.replaced }
        records[provider] = item
    }
    func remove(_ provider: Provider) {
        mutex.lock()
        defer { mutex.unlock() }
        records.removeValue(forKey: provider)
    }
}

private func expect(_ failure: Failure, _ work: () async throws -> Void) async throws {
    do {
        try await work()
        fatalError("Expected \(failure.rawValue)")
    } catch let actual as Failure {
        precondition(actual == failure, "Expected \(failure.rawValue), received \(actual.rawValue)")
    }
}

private actor RefreshCount {
    var active = 0
    var total = 0
    func simulate() async throws {
        active += 1
        total += 1
        precondition(active == 1)
        try await Task.sleep(nanoseconds: 40_000_000)
        active -= 1
    }
}

@main
struct Tests {
    static func main() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("Pronuntia space " + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        try await registration(root)
        try await validation()
        try await keychain()
        let contract = try object(Data(contentsOf: URL(fileURLWithPath: "fixtures/provider-contract.json")))
        try await rest(contract, root)
        try await realtime(contract)
        try await tokens(root)
        print("Swift registration, simulated Keychain, account, validation, OAuth, refresh serialization and provider contract tests passed.")
    }

    static func registration(_ home: URL) async throws {
        let fm = FileManager.default
        func app(_ name: String) throws -> Registration {
            let path = home.appendingPathComponent(name + ".app/Contents/MacOS/Pronuntia")
            try fm.createDirectory(at: path.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data().write(to: path)
            try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: path.path)
            return Registration(executable: path, home: home)
        }
        let original = try app("Fixture One")
        let moved = try app("Fixture Two")
        let vault = FakeVault()
        let credential = Credential(secret: "azure-fixture", location: "westus2")
        try vault.save(credential, for: .azure)
        let speech = Speech(vault: vault, registration: original) { _, _ in fatalError("Stale grant reached the provider") }
        try original.install()
        let before = try speech.revision(.azure)
        try original.install()
        let afterUpdate = try speech.revision(.azure)
        precondition(before == afterUpdate && before != credential.revision)
        try original.remove()
        try await expect(.launcher) { _ = try speech.revision(.azure) }
        try original.install()
        try await expect(.replaced) {
            _ = try await speech.perform(.azure, revision: before, op: Operation(check: .azure))
        }
        let file = original.folder.appendingPathComponent(Build.host + ".json")
        let saved = try object(Data(contentsOf: file))
        precondition(saved["allowed_extensions"] as? [String] == [Build.extensionID])
        // Updating in place must preserve a 0.8.0 registration until Disconnect.
        var legacy = saved
        legacy["description"] = "Pronuntia Companion for Firefox"
        try JSONSerialization.data(withJSONObject: legacy).write(to: file)
        try original.install()
        let existing = try speech.revision(.azure)
        precondition(existing == credential.revision)
        try await expect(.launcher) {
            try original.verifyLaunch([original.path, file.path, Build.extensionID])
        }
        try moved.install()
        let path = try moved.installedPath()
        precondition(path == moved.path)
        try await expect(.launcher) { try original.remove() }
        try moved.remove()
        try moved.remove()
        try Data("unrelated".utf8).write(to: file)
        try await expect(.launcher) { try moved.install() }
        try await expect(.launcher) { try moved.remove() }
        let other = home.appendingPathComponent("other")
        try fm.moveItem(at: file, to: other)
        try fm.createSymbolicLink(at: file, withDestinationURL: other)
        try await expect(.launcher) { try moved.install() }
        let bytes = try Data(contentsOf: other)
        precondition(bytes == Data("unrelated".utf8))
    }

    // Exercise the real queries with fake Security.framework functions. No real
    // keychain call or user credential is part of this test.
    static func keychain() async throws {
        let file = NSObject()
        let reference = Data([1, 2, 3])
        var existing: Data?
        var edits = 0
        var readable = true
        func assertTarget(_ query: CFDictionary) {
            let values = query as! Object
            precondition(values[kSecMatchItemList as String] as? [Data] == [reference])
        }
        let vault = Keychain(backend: .init(userFile: { file }, copy: { query, result in
            let values = query as! Object
            precondition((values[kSecMatchSearchList as String] as? [NSObject]) == [file])
            precondition(values[kSecAttrService as String] as? String == Build.host)
            precondition(values[kSecAttrAccount as String] as? String == "openai")
            guard readable else { return errSecInteractionNotAllowed }
            guard let existing else { return errSecItemNotFound }
            result?.pointee = [kSecValueData: existing, kSecValuePersistentRef: reference] as CFDictionary
            return errSecSuccess
        }, add: { query, _ in
            let values = query as! Object
            precondition(values[kSecUseKeychain as String] as? NSObject === file)
            if existing != nil { return errSecDuplicateItem }
            existing = values[kSecValueData as String] as? Data
            return errSecSuccess
        }, update: { query, attributes in
            assertTarget(query)
            existing = (attributes as! Object)[kSecValueData as String] as? Data
            edits += 1
            return errSecSuccess
        }, delete: { query in
            assertTarget(query)
            existing = nil
            edits += 1
            return errSecSuccess
        }))
        let original = Credential(secret: "fixture-original")
        let replacement = Credential(secret: "fixture-replacement")
        try await expect(.missing) { _ = try vault.load(.openai) }
        try vault.save(original, for: .openai, replacing: nil)
        readable = false
        try await expect(.locked) { try vault.remove(.openai, revision: original.revision) }
        try await expect(.locked) { try vault.save(replacement, for: .openai, replacing: original.revision) }
        try await expect(.replaced) { try vault.save(replacement, for: .openai, replacing: nil) }
        readable = true
        precondition(edits == 0)
        try vault.save(replacement, for: .openai, replacing: original.revision)
        try await expect(.replaced) { try vault.remove(.openai, revision: original.revision) }
        try await expect(.replaced) { try vault.save(original, for: .openai, replacing: original.revision) }
        let read = try vault.load(.openai)
        precondition(read.secret == replacement.secret)
        try vault.remove(.openai, revision: replacement.revision)
        precondition(edits == 2 && existing == nil)
        try await expect(.missing) { try vault.save(original, for: .openai, replacing: replacement.revision) }
    }

    static func validation() async throws {
        let good: Object = ["voice": Provider.azure.voices[0], "text": "Salvia apiana", "rate": 0.9]
        for patch: Object in [["command": "open"], ["url": "https://invalid.example"], ["rate": true],
                              ["text": "https://invalid.example"], ["text": "/tmp/example"], ["text": "file:secret"],
                              ["rate": 0.555], ["rate": 2], ["ipa": "a\"/>"], ["text": "<speak>"],
                              ["text": String(repeating: "a", count: 301)], ["action": "check"]] {
            try await expect(.rejected) { _ = try Operation(good.merging(patch) { _, new in new }, provider: .azure) }
        }
        try await expect(.voice) { _ = try Operation(good, provider: .google) }
        try await expect(.rejected) { try Credential(secret: "key", location: "bad.host").validate(.azure) }
        try await expect(.audio) { _ = try checkedAudio(Data(repeating: 0, count: 64)) }
        try await expect(.audio) { _ = try checkedAudio(Data(repeating: 2, count: Build.maxBytes + 2)) }
        try await expect(.audio) { _ = try Speech.wavPCM(Data(repeating: 8, count: 44)) }
        try await expect(.audio) { _ = try checkedAudio(Data("RIFFdata".utf8)) }
    }

    static let account = Credential(secret: "fixture-refresh", location: "test-project",
                                    clientID: "test.apps.googleusercontent.com", clientSecret: "test")
    static func rest(_ contract: Object, _ root: URL) async throws {
        let vault = FakeVault()
        for error in contract["errors"] as! [Object] {
            precondition(Transport.error(error["status"] as! Int).rawValue == error["expected"] as! String)
        }
        for provider in [Provider.azure, .google] {
            let fixture = contract[provider.rawValue] as! Object
            let op = try Operation(fixture["request"] as! Object, provider: provider)
            let item = provider == .google ? account : Credential(secret: "fixture-key", location: "westus2")
            try vault.save(item, for: provider)
            let stale = Speech(vault: vault, lock: AccountLock(folder: root)) { _, _ in
                fatalError("A stale Test action used a replacement account")
            }
            try await expect(.replaced) {
                _ = try await stale.perform(provider, revision: UUID().uuidString, op: Operation(check: provider))
            }
            let speech = Speech(vault: vault, lock: AccountLock(folder: root)) { req, _ in
                if req.url?.host == "oauth2.googleapis.com" {
                    return Response(status: 200, mime: nil, body: Data(#"{"access_token":"fixture-token"}"#.utf8))
                }
                if req.httpMethod == "GET" {
                    precondition(req.httpBody == nil)
                    let json: Any = provider == .azure ? [["ShortName": op.voice]] as Any : ["voices": [["name": op.voice]]]
                    return Response(status: 200, mime: nil, body: try JSONSerialization.data(withJSONObject: json))
                }
                precondition(req.url!.absoluteString == fixture["endpoint"] as! String)
                let body = String(decoding: req.httpBody!, as: UTF8.self)
                if provider == .azure {
                    precondition(body.contains(op.text!) && body.contains("0.72"))
                    precondition(req.value(forHTTPHeaderField: "Authorization") == nil)
                    precondition(req.value(forHTTPHeaderField: "Ocp-Apim-Subscription-Key") == "fixture-key")
                    return Response(status: 200, mime: "audio/pcm", body: Data(base64Encoded: fixture["response"] as! String)!)
                }
                let google = try object(req.httpBody!)
                let config = google["audioConfig"] as! Object
                precondition((google["input"] as! Object)["text"] as? String == op.text)
                precondition(config["speakingRate"] as? Double == op.rate)
                precondition(req.value(forHTTPHeaderField: "Authorization") == "Bearer fixture-token")
                precondition(req.value(forHTTPHeaderField: "Ocp-Apim-Subscription-Key") == nil)
                return Response(status: 200, mime: nil, body: try JSONSerialization.data(withJSONObject: fixture["response"]!))
            }
            guard case .ready = try await speech.perform(provider, revision: item.revision, op: Operation(check: provider)),
                  case let .audio(bytes, _) = try await speech.perform(provider, revision: item.revision, op: op)
            else { fatalError("Provider result") }
            precondition(bytes.base64EncodedString() == contract["pcm"] as! String)
            let pronounced = try Operation(["voice": op.voice, "rate": 0.72, "text": "A & B", "ipa": "tɛst"],
                                           provider: provider)
            let ipa = Speech(vault: vault, lock: AccountLock(folder: root)) { req, limit in
                if req.url?.host == "oauth2.googleapis.com" { return try await speech.send(req, limit) }
                if provider == .azure {
                    let markup = String(decoding: req.httpBody!, as: UTF8.self)
                    precondition(markup.contains(#"<phoneme alphabet="ipa" ph="tɛst">A &amp; B</phoneme>"#))
                    return Response(status: 200, mime: "audio/pcm", body: bytes)
                }
                let input = try object(req.httpBody!)["input"] as! Object
                let custom = input["customPronunciations"] as! Object
                let phrase = (custom["pronunciations"] as! [Object])[0]
                precondition(phrase["pronunciation"] as? String == "tɛst" && phrase["phrase"] as? String == "A & B")
                return Response(status: 200, mime: nil, body: try JSONSerialization.data(withJSONObject: fixture["response"]!))
            }
            _ = try await ipa.perform(provider, revision: item.revision, op: pronounced)
            for body in ["bad JSON", provider == .azure ? "[{}]" : #"{"voices":[{}]}"#] {
                let invalid = Speech(vault: vault, lock: AccountLock(folder: root)) { req, limit in
                    if req.httpMethod != "GET" { return try await speech.send(req, limit) }
                    return Response(status: 200, mime: "application/json", body: Data(body.utf8))
                }
                try await expect(.invalidProtocol) {
                    _ = try await invalid.perform(provider, revision: item.revision, op: Operation(check: provider))
                }
            }
            try await expect(.replaced) { _ = try await speech.perform(provider, revision: "old", op: op) }
            let removed = Speech(vault: vault, lock: AccountLock(folder: root)) { req, limit in
                let result = try await speech.send(req, limit)
                if req.httpMethod == "GET" { vault.remove(provider) }
                return result
            }
            try await expect(.missing) {
                _ = try await removed.perform(provider, revision: item.revision, op: Operation(check: provider))
            }
            try await expect(.missing) { _ = try await speech.perform(provider, revision: item.revision, op: op) }
        }
    }

    static func realtime(_ contract: Object) async throws {
        let fixture = contract["openai"] as! Object
        for example in fixture["failures"] as! [Object] {
            let expected = Failure(rawValue: example["expected"] as! String)!
            try await expect(expected) {
                _ = try await Realtime.exchange(Operation(check: .openai), receive: {
                    ["type": "error", "error": example["detail"]!]
                }, send: { _ in fatalError("Unexpected send") })
            }
        }
        precondition(Realtime.endpoint.absoluteString == fixture["endpoint"] as! String)
        for check in [true, false] {
            var messages = fixture["response"] as! [Object]
            let op = try check ? Operation(check: .openai) : Operation(fixture["request"] as! Object, provider: .openai)
            var sent = [Object]()
            let result = try await Realtime.exchange(op, receive: { messages.removeFirst() }, send: { sent.append($0) })
            if check {
                guard case .ready = result, sent.count == 1 else { fatalError("Check requested speech") }
            } else {
                guard case let .audio(data, _) = result, sent.count == 2 else { fatalError("Missing audio") }
                precondition(data.base64EncodedString() == contract["pcm"] as! String)
            }
        }
        try await expect(.quota) {
            _ = try await Realtime.exchange(Operation(check: .openai), receive: {
                ["type": "error", "error": ["code": "insufficient_quota"]]
            }, send: { _ in fatalError("Unexpected send") })
        }
        try await expect(.replaced) {
            var messages = fixture["response"] as! [Object]
            let op = try Operation(fixture["request"] as! Object, provider: .openai)
            _ = try await Realtime.exchange(op, authorize: { throw Failure.replaced },
                receive: { messages.removeFirst() },
                send: { precondition($0["type"] as? String == "session.update") })
        }
    }

    private static func connectClient(_ callback: Callback) throws -> Int32 {
        let client = socket(AF_INET, SOCK_STREAM, 0)
        guard client >= 0 else { throw Failure.network }
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = UInt16(URL(string: callback.uri)!.port!).bigEndian
        address.sin_addr.s_addr = inet_addr("127.0.0.1")
        let connected = withUnsafePointer(to: &address) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                connect(client, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        guard connected == 0 else { close(client); throw Failure.network }
        return client
    }

    static func tokens(_ root: URL) async throws {
        // Queue two complete requests. The first cannot consume another
        // sign-in's code. A valid second request must still complete.
        let callback = try Callback(timeout: 3)
        let host = callback.uri.dropFirst("http://".count).dropLast()
        for state in ["wrong", "right"] {
            let client = try connectClient(callback)
            defer { close(client) }
            let request = "GET /?code=\(state)-code&state=\(state) HTTP/1.1\r\nHost: \(host)\r\n\r\n"
            let sent = request.withCString { Darwin.send(client, $0, request.utf8.count, 0) }
            precondition(sent == request.utf8.count)
        }
        let accepted = try await callback.wait(state: "right")
        precondition(accepted == "right-code")

        let cancelled = try Callback()
        let pending = Task { try await cancelled.wait(state: "cancel") }
        try await Task.sleep(nanoseconds: 50_000_000)
        let cancelledAt = ProcessInfo.processInfo.systemUptime
        pending.cancel()
        do {
            _ = try await pending.value
            fatalError("The cancelled sign-in returned a code")
        } catch is CancellationError {}
        precondition(ProcessInfo.processInfo.systemUptime - cancelledAt < 1)
        let expired = try Callback(timeout: 0.05)
        let client = try connectClient(expired)
        defer { close(client) }
        let started = ProcessInfo.processInfo.systemUptime
        try await expect(.auth) { _ = try await expired.wait(state: "expired") }
        precondition(ProcessInfo.processInfo.systemUptime - started < 1)
        // Even if the Callback is retained, its one listener must have closed.
        try await expect(.auth) { _ = try await expired.wait(state: "expired") }
        let uri = "http://127.0.0.1:9000/"
        let request = "GET /?code=test&state=right HTTP/1.1\r\nHost: 127.0.0.1:9000\r\n\r\n"
        let code = try Callback.code(request, uri: uri, state: "right")
        let wrong = try Callback.code(request, uri: uri, state: "wrong")
        precondition(code == "test" && wrong == nil)
        precondition(OAuth.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") ==
                     "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        let vault = FakeVault()
        try vault.save(account, for: .google)
        let counter = RefreshCount()
        let speech = Speech(vault: vault, lock: AccountLock(folder: root)) { req, _ in
            if req.url?.host == "oauth2.googleapis.com" {
                let form = String(decoding: req.httpBody!, as: UTF8.self)
                precondition(form.contains("grant_type=refresh_token") && !form.contains("voice"))
                try await counter.simulate()
                return Response(status: 200, mime: nil, body: Data(#"{"access_token":"new","refresh_token":"rotated"}"#.utf8))
            }
            return Response(status: 200, mime: nil, body: Data(#"{"voices":[{"name":"en-US-Chirp3-HD-Kore"}]}"#.utf8))
        }
        async let first = speech.perform(.google, revision: account.revision, op: Operation(check: .google))
        async let second = speech.perform(.google, revision: account.revision, op: Operation(check: .google))
        _ = try await (first, second)
        let saved = try vault.load(.google)
        let count = await counter.total
        precondition(saved.secret == "rotated" && saved.revision == account.revision && count == 2)
        try await expect(.auth) {
            _ = try await OAuth.refresh(account) { _, _ in Response(status: 400, mime: nil, body: Data()) }
        }
    }
}
