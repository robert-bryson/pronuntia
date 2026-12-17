import Foundation

struct Response {
    let status: Int
    let mime: String?
    let body: Data
}

typealias SendHTTP = (URLRequest, Int) async throws -> Response

// Never forward credential headers or OAuth form bodies to a redirect.
final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum Transport {
    static func session() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForResource = 20
        config.timeoutIntervalForRequest = 20
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }

    static func send(_ request: URLRequest, _ limit: Int) async throws -> Response {
        let session = session()
        defer { session.invalidateAndCancel() }
        let (stream, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw Failure.invalidProtocol }
        var data = Data()
        if (200..<300).contains(http.statusCode) {
            guard http.expectedContentLength <= limit else { throw Failure.audio }
            for try await byte in stream {
                guard data.count < limit else { throw Failure.audio }
                data.append(byte)
            }
        }
        return Response(status: http.statusCode, mime: http.mimeType, body: data)
    }

    static func deadline(_ work: @escaping () async throws -> Output) async throws -> Output {
        do {
            return try await withThrowingTaskGroup(of: Output.self) { group in
                group.addTask { try await work() }
                group.addTask {
                    try await Task.sleep(nanoseconds: 20_000_000_000)
                    throw Failure.providerTimeout
                }
                defer { group.cancelAll() }
                guard let output = try await group.next() else { throw Failure.network }
                return output
            }
        } catch let issue as Failure { throw issue }
        catch let error as URLError where error.code == .timedOut { throw Failure.providerTimeout }
        catch { throw Failure.network }
    }

    static func error(_ status: Int) -> Failure {
        switch status {
        case 400: return .rejected
        case 401: return .auth
        case 403, 404: return .access
        case 429: return .busy
        case 500...: return .service
        default: return .provider
        }
    }
}
