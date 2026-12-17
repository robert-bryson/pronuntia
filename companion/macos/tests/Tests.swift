import Foundation

private final class FakeVault: Vault {
    private var records: [Provider: Credential] = [:]
    func load(_ provider: Provider) throws -> Credential {
        guard let value = records[provider] else { throw Failure.missing }
        return value
    }
    func save(_ item: Credential, for provider: Provider) throws {
        try item.validate(provider)
        records[provider] = item
    }
    func remove(_ provider: Provider) { records.removeValue(forKey: provider) }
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
        let contract = try object(Data(contentsOf: URL(fileURLWithPath: "fixtures/provider-contract.json")))
        try await rest(contract, root)
        try await realtime(contract)
        try await tokens(root)
        print("Swift registration, account, validation, OAuth, refresh serialization and provider contract tests passed.")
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
        try original.install()
        try original.install()
        let file = original.folder.appendingPathComponent(Build.host + ".json")
        let saved = try object(Data(contentsOf: file))
        precondition(saved["allowed_extensions"] as? [String] == [Build.extensionID])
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

    static func tokens(_ root: URL) async throws {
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
