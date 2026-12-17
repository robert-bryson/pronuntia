import Foundation

struct Speech {
    let vault: Vault
    let registration: Registration?
    let lock: AccountLock
    let send: SendHTTP

    init(vault: Vault, registration: Registration? = nil, lock: AccountLock = AccountLock(),
         send: @escaping SendHTTP = Transport.send) {
        self.vault = vault
        self.registration = registration
        self.lock = lock
        self.send = send
    }

    private func boundRevision(_ item: Credential) throws -> String {
        try registration?.revision(item.revision) ?? item.revision
    }

    func revision(_ provider: Provider) throws -> String { try boundRevision(vault.load(provider)) }

    func perform(_ provider: Provider, revision: String, op: Operation) async throws -> Output {
        func load() throws -> Credential {
            let item = try vault.load(provider)
            guard try boundRevision(item) == revision else { throw Failure.replaced }
            try item.validate(provider)
            return item
        }
        return try await Transport.deadline {
            let item = try load()
            let result: Output
            switch provider {
            case .openai:
                result = try await Realtime.run(key: item.secret, op: op, authorize: { _ = try load() })
            case .azure:
                result = try await azure(op, region: item.location, key: item.secret)
            case .google:
                let token = try await lock.withLock {
                    let record = try load()
                    let tokens = try await OAuth.refresh(record, send: send)
                    if let rotated = tokens.refresh, rotated != record.secret {
                        try vault.save(record.renewed(with: rotated), for: .google, replacing: record.revision)
                    }
                    return tokens.access
                }
                _ = try load()
                result = try await google(op, project: item.location, token: token)
            }
            // An account can be removed or replaced while the provider responds.
            _ = try load()
            return result
        }
    }

    private func response(_ request: URLRequest, limit: Int) async throws -> Response {
        try Task.checkCancellation()
        let response = try await send(request, limit)
        guard (200..<300).contains(response.status) else { throw Transport.error(response.status) }
        return response
    }

    private func checkVoice(_ request: URLRequest, voice: String, field: String, list: String? = nil) async throws -> Output {
        let reply = try await response(request, limit: 4 * 1024 * 1024)
        guard let json = try? JSONSerialization.jsonObject(with: reply.body) else { throw Failure.invalidProtocol }
        let items: Any?
        if let list { items = (json as? Object)?[list] } else { items = json }
        guard let voices = items as? [Object] else { throw Failure.invalidProtocol }
        let names = voices.compactMap { $0[field] as? String }
        guard names.count == voices.count else { throw Failure.invalidProtocol }
        guard names.contains(voice) else { throw Failure.voice }
        return .ready
    }

    private func google(_ op: Operation, project: String, token: String) async throws -> Output {
        let path = op.text == nil ? "voices?languageCode=en-US" : "text:synthesize"
        guard let endpoint = URL(string: "https://texttospeech.googleapis.com/v1/" + path) else { throw Failure.rejected }
        var req = URLRequest(url: endpoint)
        req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        req.setValue(project, forHTTPHeaderField: "x-goog-user-project")
        guard let text = op.text else {
            return try await checkVoice(req, voice: op.voice, field: "name", list: "voices")
        }
        var input: Object = ["text": text]
        if let ipa = op.ipa {
            input["customPronunciations"] = ["pronunciations": [[
                "phrase": text, "phoneticEncoding": "PHONETIC_ENCODING_IPA", "pronunciation": ipa
            ]]]
        }
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "input": input, "voice": ["languageCode": "en-US", "name": op.voice],
            "audioConfig": ["audioEncoding": "LINEAR16", "speakingRate": op.rate, "sampleRateHertz": Build.sampleRate]
        ] as Object)
        let reply = try await response(req, limit: 4 * Build.maxBytes / 3 + 16384)
        guard let encoded = try? object(reply.body)["audioContent"] as? String,
              let wave = Data(base64Encoded: encoded), wave.base64EncodedString() == encoded else { throw Failure.audio }
        return .audio(try Self.wavPCM(wave))
    }

    private func azure(_ op: Operation, region: String, key: String) async throws -> Output {
        let path = op.text == nil ? "voices/list" : "v1"
        guard let endpoint = URL(string: "https://\(region).tts.speech.microsoft.com/cognitiveservices/" + path)
        else { throw Failure.rejected }
        var req = URLRequest(url: endpoint)
        req.setValue(key, forHTTPHeaderField: "Ocp-Apim-Subscription-Key")
        req.setValue("Pronuntia", forHTTPHeaderField: "User-Agent")
        guard let text = op.text else {
            return try await checkVoice(req, voice: op.voice, field: "ShortName")
        }
        req.httpMethod = "POST"
        req.setValue("application/ssml+xml", forHTTPHeaderField: "Content-Type")
        req.setValue("raw-24khz-16bit-mono-pcm", forHTTPHeaderField: "X-Microsoft-OutputFormat")
        let escaped = text.replacingOccurrences(of: "&", with: "&amp;")
        let phrase = op.ipa.map { "<phoneme alphabet=\"ipa\" ph=\"\($0)\">\(escaped)</phoneme>" } ?? escaped
        let markup = "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"en-US\">" +
            "<voice name=\"\(op.voice)\"><prosody rate=\"\(op.rate)\">\(phrase)</prosody></voice></speak>"
        req.httpBody = Data(markup.utf8)
        let reply = try await response(req, limit: Build.maxBytes)
        guard reply.mime == "audio/pcm" || reply.mime == "application/octet-stream" else { throw Failure.audio }
        return .audio(try checkedAudio(reply.body))
    }

    // Google LINEAR16 is a RIFF file. Skip optional chunks and their alignment byte.
    static func wavPCM(_ bytes: Data) throws -> Data {
        func value(_ index: Int, _ length: Int = 4) -> Int {
            (0..<length).reduce(0) { $0 | Int(bytes[index + $1]) << ($1 * 8) }
        }
        func tag(_ index: Int) -> String { String(decoding: bytes[index..<index + 4], as: UTF8.self) }
        guard bytes.count >= 44, tag(0) == "RIFF", tag(8) == "WAVE", value(4) == bytes.count - 8
        else { throw Failure.audio }
        var correct = false
        var pos = 12
        while pos + 8 <= bytes.count {
            let size = value(pos + 4)
            let start = pos + 8
            guard start + size <= bytes.count else { throw Failure.audio }
            if tag(pos) == "fmt " {
                correct = size >= 16 && value(start, 2) == 1 && value(start + 2, 2) == 1 &&
                    value(start + 4) == Build.sampleRate && value(start + 8) == Build.sampleRate * 2 &&
                    value(start + 12, 2) == 2 && value(start + 14, 2) == 16
            }
            if tag(pos) == "data", correct { return try checkedAudio(bytes.subdata(in: start..<start + size)) }
            pos = start + size + size % 2
        }
        throw Failure.audio
    }
}
