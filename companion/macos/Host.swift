import Foundation

// One Firefox port owns one process. Only framed JSON may reach stdout.
enum Host {
    static func readExactly(_ size: Int) throws -> Data {
        var data = Data()
        while data.count < size {
            guard let part = try FileHandle.standardInput.read(upToCount: size - data.count),
                  !part.isEmpty else { throw Failure.invalidProtocol }
            data.append(part)
        }
        return data
    }

    static func read() throws -> Object {
        let length = try readExactly(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) }
        guard length > 0, length <= 8192 else { throw Failure.rejected }
        return try object(readExactly(Int(length)))
    }

    static func write(_ frame: Object) throws {
        let data = try JSONSerialization.data(withJSONObject: frame)
        guard data.count < 1_000_000 else { throw Failure.audio }
        var length = UInt32(data.count)
        var packet = withUnsafeBytes(of: &length) { Data($0) }
        packet.append(data)
        try FileHandle.standardOutput.write(contentsOf: packet)
    }

    static func run(verify: () throws -> Void, revision: (Provider) throws -> String,
                    perform: (Provider, String, Operation) async throws -> Output) async {
        guard let hello = try? read(), let id = hello["id"] as? String, UUID(uuidString: id) != nil,
              let name = hello["provider"] as? String, let provider = Provider(rawValue: name) else { return }
        func matches(_ frame: Object, _ kind: String) -> Bool {
            guard let v = frame["v"] as? NSNumber, CFGetTypeID(v) != CFBooleanGetTypeID() else { return false }
            return v == 1 && frame["kind"] as? String == kind && frame["provider"] as? String == name
                && frame["id"] as? String == id
        }
        func send(_ kind: String, _ fields: Object = [:]) throws {
            try write(fields.merging(["v": 1, "id": id, "provider": name, "kind": kind]) { _, fixed in fixed })
        }
        do {
            guard hello.count == 4, matches(hello, "status") else { throw Failure.version }
            try verify()
            let current = try revision(provider)
            try send("status", ["revision": current])
            // A local check or cache hit closes the port after status.
            guard let frame = try? read() else { return }
            guard frame.count == 6, matches(frame, "request"), let input = frame["request"] as? Object
            else { throw Failure.rejected }
            guard frame["revision"] as? String == current else { throw Failure.replaced }
            let operation = try Operation(input, provider: provider)
            // A closed pipe cancels all network work even while waiting for a response.
            DispatchQueue.global().async {
                _ = try? FileHandle.standardInput.read(upToCount: 1)
                exit(0)
            }
            switch try await perform(provider, current, operation) {
            case .ready:
                try send("ready")
            case .audio(let bytes, let first):
                let data = try checkedAudio(bytes)
                for offset in stride(from: 0, to: data.count, by: Build.chunkBytes) {
                    let part = data[offset..<min(offset + Build.chunkBytes, data.count)]
                    try send("chunk", ["index": offset / Build.chunkBytes, "data": part.base64EncodedString()])
                }
                var fields: Object = ["bytes": data.count]
                fields["firstAudioMs"] = first
                try send("end", fields)
            }
        } catch {
            try? send("error", ["error": ((error as? Failure) ?? .invalidProtocol).rawValue])
        }
    }
}
