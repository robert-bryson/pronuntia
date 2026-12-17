import AppKit
import CryptoKit
import Foundation

private extension Data {
    var urlSafe: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

enum OAuth {
    struct Tokens {
        let access: String
        let refresh: String?
    }
    static let scope = "https://www.googleapis.com/auth/cloud-platform"
    static func nonce() -> String {
        SymmetricKey(size: .bits256).withUnsafeBytes { Data($0).urlSafe }
    }
    static func challenge(_ verifier: String) -> String {
        Data(SHA256.hash(data: Data(verifier.utf8))).urlSafe
    }

    static func authorize(_ item: Credential) async throws -> Credential {
        try item.validate(.google)
        let verifier = nonce()
        let state = nonce()
        let listener = try Callback()
        var query = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        query.queryItems = [
            .init(name: "client_id", value: item.clientID), .init(name: "redirect_uri", value: listener.uri),
            .init(name: "response_type", value: "code"), .init(name: "scope", value: scope),
            .init(name: "state", value: state), .init(name: "code_challenge", value: challenge(verifier)),
            .init(name: "code_challenge_method", value: "S256"), .init(name: "access_type", value: "offline"),
            .init(name: "prompt", value: "consent")
        ]
        guard let url = query.url, await MainActor.run(body: { NSWorkspace.shared.open(url) }) else { throw Failure.auth }
        let code = try await listener.wait(state: state)
        try Task.checkCancellation()
        let tokens = try await exchange(item, ["grant_type": "authorization_code", "code": code,
                                              "redirect_uri": listener.uri, "code_verifier": verifier], send: Transport.send)
        guard let refresh = tokens.refresh else { throw Failure.auth }
        return Credential(secret: refresh, location: item.location, clientID: item.clientID, clientSecret: item.clientSecret)
    }

    static func refresh(_ item: Credential, send: SendHTTP) async throws -> Tokens {
        try await exchange(item, ["grant_type": "refresh_token", "refresh_token": item.secret], send: send)
    }

    private static func exchange(_ item: Credential, _ params: [String: String], send: SendHTTP) async throws -> Tokens {
        var fields = params
        fields["client_id"] = item.clientID
        if !item.clientSecret.isEmpty { fields["client_secret"] = item.clientSecret }
        var req = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))
        req.httpBody = Data(fields.map { key, value in
            key + "=" + (value.addingPercentEncoding(withAllowedCharacters: allowed) ?? "")
        }.joined(separator: "&").utf8)
        let response = try await send(req, 65536)
        guard response.status == 200 else {
            throw response.status == 400 ? Failure.auth : Transport.error(response.status)
        }
        let json = try object(response.body)
        guard let token = json["access_token"] as? String, !token.isEmpty,
              token.utf8.allSatisfy({ (33...126).contains($0) }) else { throw Failure.auth }
        return Tokens(access: token, refresh: json["refresh_token"] as? String)
    }
}

// The app listens on a random IPv4 loopback port only during interactive sign-in.
// A private dispatch queue keeps blocking socket reads off Swift's cooperative pool.
final class Callback: @unchecked Sendable {
    private let fd: Int32
    let uri: String

    init() throws {
        let socketID = socket(AF_INET, SOCK_STREAM, 0)
        guard socketID >= 0 else { throw Failure.network }
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_addr.s_addr = inet_addr("127.0.0.1")
        var size = socklen_t(MemoryLayout<sockaddr_in>.size)
        let success = withUnsafeMutablePointer(to: &address) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { addr in
                bind(socketID, addr, size) == 0 && listen(socketID, 4) == 0 && getsockname(socketID, addr, &size) == 0
            }
        }
        guard success else { close(socketID); throw Failure.network }
        fd = socketID
        uri = "http://127.0.0.1:\(UInt16(bigEndian: address.sin_port))/"
    }

    deinit { close(fd) }

    static func code(_ request: String, uri: String, state: String) throws -> String? {
        let lines = request.components(separatedBy: "\r\n")
        guard let line = lines.first else { return nil }
        let fields = line.split(separator: " ")
        let host = uri.dropFirst("http://".count).dropLast()
        guard fields.count == 3, fields[0] == "GET", fields[1].hasPrefix("/?"),
              lines.contains(where: { $0.lowercased() == "host: " + host }),
              let items = URLComponents(string: String(fields[1]))?.queryItems else { return nil }
        let states = items.filter { $0.name == "state" }
        guard states.count == 1, states[0].value == state else { return nil }
        let codes = items.filter { $0.name == "code" }
        guard codes.count == 1, let code = codes[0].value, !code.isEmpty,
              !items.contains(where: { $0.name == "error" }) else { throw Failure.auth }
        return code
    }

    private func read(_ client: Int32, state: String) throws -> String? {
        defer { close(client) }
        var option: Int32 = 1
        setsockopt(client, SOL_SOCKET, SO_NOSIGPIPE, &option, socklen_t(MemoryLayout.size(ofValue: option)))
        var bytes = [UInt8](repeating: 0, count: 8192)
        var offset = 0
        let deadline = Date().addingTimeInterval(3)
        while offset < bytes.count && Date() < deadline {
            var event = pollfd(fd: client, events: Int16(POLLIN), revents: 0)
            guard poll(&event, 1, 500) > 0 else { return nil }
            let count = bytes.withUnsafeMutableBytes { recv(client, $0.baseAddress! + offset, $0.count - offset, 0) }
            guard count > 0 else { return nil }
            offset += count
            let request = String(decoding: bytes.prefix(offset), as: UTF8.self)
            if request.contains("\r\n\r\n") {
                let result = try Self.code(request, uri: uri, state: state)
                let status = result == nil ? "400 Bad Request" : "200 OK"
                let response = "HTTP/1.1 \(status)\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\n" +
                    "Referrer-Policy: no-referrer\r\nConnection: close\r\n\r\nReturn to Pronuntia Companion to check sign-in."
                response.withCString { _ = Darwin.send(client, $0, response.utf8.count, 0) }
                return result
            }
        }
        return nil
    }

    func wait(state: String) async throws -> String {
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                DispatchQueue.global().async { [self] in
                    defer { shutdown(fd, SHUT_RDWR) }
                    let deadline = Date().addingTimeInterval(180)
                    while Date() < deadline {
                        var event = pollfd(fd: fd, events: Int16(POLLIN), revents: 0)
                        if poll(&event, 1, 500) == 0 { continue }
                        let client = accept(fd, nil, nil)
                        guard client >= 0 else { break }
                        do {
                            if let code = try read(client, state: state) {
                                continuation.resume(returning: code)
                                return
                            }
                        } catch {
                            continuation.resume(throwing: error)
                            return
                        }
                    }
                    continuation.resume(throwing: Failure.auth)
                }
            }
        } onCancel: { _ = shutdown(self.fd, SHUT_RDWR) }
    }
}
