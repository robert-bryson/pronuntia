import Foundation

struct Speech {
    let vault: Vault
    let lock: AccountLock
    let send: SendHTTP

    init(vault: Vault, lock: AccountLock = AccountLock(), send: @escaping SendHTTP = Transport.send) {
        self.vault = vault
        self.lock = lock
        self.send = send
    }

    func perform(_ provider: Provider, revision: String, op: Operation) async throws -> Output {
        func load() throws -> Credential {
            let item = try vault.load(provider)
            guard item.revision == revision else { throw Failure.replaced }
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
                result = try await rest(provider, item, op)
            case .google:
                let token = try await lock.withLock {
                    let record = try load()
                    let tokens = try await OAuth.refresh(record, send: send)
                    if let rotated = tokens.refresh, rotated != record.secret {
                        try vault.save(Credential(secret: rotated, location: record.location, clientID: record.clientID,
                                                  clientSecret: record.clientSecret, revision: revision), for: .google)
                    }
                    return tokens.access
                }
                _ = try load()
                result = try await rest(provider, item, op, token: token)
            }
            // An account can be removed or replaced while the provider responds.
            _ = try load()
            return result
        }
    }

    private func rest(_ provider: Provider, _ item: Credential, _ op: Operation, token: String = "") async throws -> Output {
        let google = provider == .google
        let checking = op.text == nil
        let url = google ?
            "https://texttospeech.googleapis.com/v1/" + (checking ? "voices?languageCode=en-US" : "text:synthesize") :
            "https://\(item.location).tts.speech.microsoft.com/cognitiveservices/" + (checking ? "voices/list" : "v1")
        guard let endpoint = URL(string: url) else { throw Failure.rejected }
        var req = URLRequest(url: endpoint)
        if google {
            req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
            req.setValue(item.location, forHTTPHeaderField: "x-goog-user-project")
        } else {
            req.setValue(item.secret, forHTTPHeaderField: "Ocp-Apim-Subscription-Key")
            req.setValue("Pronuntia", forHTTPHeaderField: "User-Agent")
        }
        if let text = op.text {
            req.httpMethod = "POST"
            if google {
                var input: Object = ["text": text]
                if let ipa = op.ipa {
                    input["customPronunciations"] = ["pronunciations": [[
                        "phrase": text, "phoneticEncoding": "PHONETIC_ENCODING_IPA", "pronunciation": ipa
                    ]]]
                }
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.httpBody = try JSONSerialization.data(withJSONObject: [
                    "input": input, "voice": ["languageCode": "en-US", "name": op.voice],
                    "audioConfig": ["audioEncoding": "LINEAR16", "speakingRate": op.rate, "sampleRateHertz": Build.sampleRate]
                ] as Object)
            } else {
                req.setValue("application/ssml+xml", forHTTPHeaderField: "Content-Type")
                req.setValue("raw-24khz-16bit-mono-pcm", forHTTPHeaderField: "X-Microsoft-OutputFormat")
                let escaped = text.replacingOccurrences(of: "&", with: "&amp;")
                let phrase = op.ipa.map { "<phoneme alphabet=\"ipa\" ph=\"\($0)\">\(escaped)</phoneme>" } ?? escaped
                let markup = "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"en-US\">" +
                    "<voice name=\"\(op.voice)\"><prosody rate=\"\(op.rate)\">\(phrase)</prosody></voice></speak>"
                req.httpBody = Data(markup.utf8)
            }
        }
        try Task.checkCancellation()
        let max = checking ? 4 * 1024 * 1024 : google ? 4 * Build.maxBytes / 3 + 16384 : Build.maxBytes
        let response = try await send(req, max)
        guard (200..<300).contains(response.status) else { throw Transport.error(response.status) }
        if checking {
            let json = try JSONSerialization.jsonObject(with: response.body)
            let list: Any? = google ? (json as? Object)?["voices"] : json
            guard let voices = list as? [Object] else { throw Failure.invalidProtocol }
            guard voices.contains(where: { $0[google ? "name" : "ShortName"] as? String == op.voice })
            else { throw Failure.voice }
            return .ready
        }
        if google {
            guard let encoded = try? object(response.body)["audioContent"] as? String,
                  let wave = Data(base64Encoded: encoded), wave.base64EncodedString() == encoded else { throw Failure.audio }
            return .audio(try Self.wavPCM(wave))
        }
        guard response.mime == "audio/pcm" || response.mime == "application/octet-stream" else { throw Failure.audio }
        return .audio(try checkedAudio(response.body))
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
