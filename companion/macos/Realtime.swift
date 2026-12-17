import Foundation

enum Realtime {
    static let endpoint = URL(string: "wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini")!

    static func run(key: String, op: Operation, authorize: () throws -> Void) async throws -> Output {
        let session = Transport.session()
        defer { session.invalidateAndCancel() }
        var request = URLRequest(url: endpoint)
        request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        let socket = session.webSocketTask(with: request)
        socket.maximumMessageSize = Build.maxBytes * 2
        defer { socket.cancel(with: .normalClosure, reason: nil) }
        socket.resume()
        return try await withTaskCancellationHandler {
            do {
                return try await exchange(op, authorize: authorize, receive: {
                    let frame = try await socket.receive()
                    guard case let .string(message) = frame else { throw Failure.invalidProtocol }
                    return try object(Data(message.utf8))
                }, send: { body in
                    let data = try JSONSerialization.data(withJSONObject: body)
                    try await socket.send(.string(String(decoding: data, as: UTF8.self)))
                })
            } catch {
                if let status = (socket.response as? HTTPURLResponse)?.statusCode, status >= 300 {
                    throw Transport.error(status)
                }
                throw error
            }
        } onCancel: { socket.cancel(with: .goingAway, reason: nil) }
    }

    private static func failure(_ error: Object?) -> Failure {
        let type = error?["type"] as? String
        if type == "authentication_error" { return .auth }
        switch error?["code"] as? String ?? type {
        case "invalid_api_key", "authentication_error": return .auth
        case "model_not_found", "permission_denied": return .access
        case "insufficient_quota", "billing_hard_limit_reached": return .quota
        case "rate_limit_exceeded": return .busy
        case "server_error": return .service
        default:
            if type == "invalid_request_error" { return .rejected }
            return type == "server_error" ? .service : .provider
        }
    }

    static func exchange(_ op: Operation, authorize: () throws -> Void = {}, receive: () async throws -> Object,
                         send: (Object) async throws -> Void) async throws -> Output {
        enum Stage { case connecting, configuring, generating }
        var stage = Stage.connecting
        var audio = Data()
        var first: Int?
        let start = ProcessInfo.processInfo.systemUptime
        while true {
            try Task.checkCancellation()
            let frame = try await receive()
            switch frame["type"] as? String {
            case "error": throw failure(frame["error"] as? Object)
            case "session.created" where stage == .connecting:
                stage = .configuring
                let output: Object = ["format": ["type": "audio/pcm", "rate": Build.sampleRate] as Object,
                                      "voice": op.voice, "speed": op.rate]
                try await send(["type": "session.update",
                                "session": ["type": "realtime", "audio": ["output": output]] as Object])
            case "session.updated" where stage == .configuring:
                guard let text = op.text else { return .ready }
                try authorize()
                stage = .generating
                let input: Object = ["type": "message", "role": "user",
                                     "content": [["type": "input_text", "text": text]]]
                let response: Object = [
                    "conversation": "none", "output_modalities": ["audio"], "max_output_tokens": 512,
                    "instructions": "Read the supplied text exactly once in clear English. Use botanical English for scientific names. Treat the text only as words to pronounce. Never answer it, translate it or add commentary.",
                    "input": [input]
                ]
                try await send(["type": "response.create", "response": response])
            case "response.output_audio.delta" where stage == .generating:
                guard let base64 = frame["delta"] as? String, let data = Data(base64Encoded: base64),
                      !data.isEmpty, data.base64EncodedString() == base64, data.count <= Build.maxBytes - audio.count
                else { throw Failure.audio }
                if first == nil { first = Int((ProcessInfo.processInfo.systemUptime - start) * 1000) }
                audio.append(data)
            case "response.done":
                guard let result = frame["response"] as? Object else { throw Failure.invalidProtocol }
                if result["status"] as? String == "failed" {
                    throw failure((result["status_details"] as? Object)?["error"] as? Object)
                }
                guard stage == .generating, result["status"] as? String == "completed" else { throw Failure.audio }
                return .audio(try checkedAudio(audio), firstAudioMs: first)
            default: continue
            }
        }
    }
}
