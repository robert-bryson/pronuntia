import Foundation

typealias Object = [String: Any]

enum Failure: String, Error {
    case launcher, locked, missing, replaced, version, rejected, voice, audio, providerTimeout
    case auth, access, quota, busy, network, service, provider, invalidProtocol = "protocol"
}

enum Provider: String, CaseIterable, Codable, Identifiable {
    case azure, openai, google
    var id: String { rawValue }
    var voices: [String] { Build.voices[rawValue]! }
}

struct Operation {
    let voice: String
    let text: String?
    let rate: Double
    let ipa: String?

    init(check provider: Provider) {
        voice = provider.voices[0]
        text = nil
        rate = 0.9
        ipa = nil
    }

    init(_ input: Object, provider: Provider) throws {
        guard let voice = input["voice"] as? String, provider.voices.contains(voice) else { throw Failure.voice }
        self.voice = voice
        if input["action"] as? String == "check", input.count == 2 {
            text = nil
            ipa = nil
            rate = 0.9
            return
        }
        guard Set(input.keys).isSubset(of: ["voice", "rate", "text", "ipa"]),
              let text = input["text"] as? String, text.utf16.count <= 300,
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              text.range(of: #"[<>/\\\p{Cc}]|(?:^|\s)[a-zA-Z][a-zA-Z0-9+.-]*:"#, options: .regularExpression) == nil,
              let number = input["rate"] as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID(),
              (0.5...1.5).contains(number.doubleValue),
              (number.doubleValue * 100).rounded() / 100 == number.doubleValue else { throw Failure.rejected }
        if input["ipa"] != nil {
            guard provider != .openai, let ipa = input["ipa"] as? String, ipa.utf16.count <= 300,
                  ipa.range(of: #"\p{L}"#, options: .regularExpression) != nil,
                  ipa.range(of: #"[^\p{L}\p{M} .ˈˌːˑ‿]"#, options: .regularExpression) == nil else { throw Failure.rejected }
        }
        self.ipa = input["ipa"] as? String
        self.text = text
        self.rate = number.doubleValue
    }
}

enum Output {
    case ready
    case audio(Data, firstAudioMs: Int? = nil)
}

func checkedAudio(_ data: Data) throws -> Data {
    guard !data.isEmpty, data.count <= Build.maxBytes, data.count.isMultiple(of: 2),
          !data.starts(with: "RIFF".utf8) else { throw Failure.audio }
    var start: Int?
    for index in stride(from: 0, to: data.count, by: 2) {
        let sample = Int(Int8(bitPattern: data[index + 1])) * 256 + Int(data[index])
        if abs(sample) > 32 {
            if let start, index - start >= 4 { return data }
            if start == nil { start = index }
        }
    }
    throw Failure.audio
}

func object(_ data: Data) throws -> Object {
    guard let value = try? JSONSerialization.jsonObject(with: data) as? Object else { throw Failure.invalidProtocol }
    return value
}
