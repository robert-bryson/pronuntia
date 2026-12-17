import Foundation
import Security
import LocalAuthentication

struct Credential: Codable {
    let revision: String
    let secret: String
    let location: String
    let clientID: String
    let clientSecret: String

    init(secret: String, location: String = "", clientID: String = "", clientSecret: String = "",
         revision: String = UUID().uuidString) {
        self.secret = secret
        self.location = location
        self.clientID = clientID
        self.clientSecret = clientSecret
        self.revision = revision
    }

    func validate(_ provider: Provider) throws {
        guard !secret.isEmpty, secret.utf8.count <= 8192, secret.utf8.allSatisfy({ (33...126).contains($0) }) else {
            throw Failure.rejected
        }
        switch provider {
        case .azure:
            guard location.range(of: #"^[a-z][a-z0-9]{1,39}\z"#, options: .regularExpression) != nil
            else { throw Failure.rejected }
        case .google:
            guard location.range(of: #"^[a-z][a-z0-9-]{4,28}[a-z0-9]\z"#, options: .regularExpression) != nil,
                  clientID.range(of: #"^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com\z"#, options: .regularExpression) != nil else { throw Failure.rejected }
        case .openai: break
        }
    }
}

protocol Vault {
    func load(_ provider: Provider) throws -> Credential
    func save(_ item: Credential, for provider: Provider) throws
    func remove(_ provider: Provider) throws
}

// The UI and the Firefox host run the same executable. Use the user's local login
// keychain and its application ACL, with no shared access group or synchronization.
struct Keychain: Vault {
    let interactive: Bool

    private func query(_ provider: Provider) -> Object {
        var search: Object = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Build.host,
            kSecAttrAccount as String: provider.rawValue
        ]
        if !interactive {
            let context = LAContext()
            context.interactionNotAllowed = true
            search[kSecUseAuthenticationContext as String] = context
        }
        return search
    }

    func load(_ provider: Provider) throws -> Credential {
        var search = query(provider)
        search[kSecReturnData as String] = true
        search[kSecMatchLimit as String] = kSecMatchLimitOne
        var value: CFTypeRef?
        let status = SecItemCopyMatching(search as CFDictionary, &value)
        if status == errSecItemNotFound { throw Failure.missing }
        guard status == errSecSuccess, let data = value as? Data,
              let item = try? JSONDecoder().decode(Credential.self, from: data) else { throw Failure.locked }
        try item.validate(provider)
        return item
    }

    func save(_ item: Credential, for provider: Provider) throws {
        try item.validate(provider)
        let search = query(provider)
        let values = [kSecValueData as String: try JSONEncoder().encode(item)]
        var status = SecItemUpdate(search as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            let add = search.merging(values) { _, new in new }
            status = SecItemAdd(add as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw Failure.locked }
    }

    func remove(_ provider: Provider) throws {
        let status = SecItemDelete(query(provider) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.locked }
    }
}

// Serialize Google refresh and account changes across separate Firefox host processes.
// The lock contains no credential data. The OS releases it if a host is terminated.
struct AccountLock {
    let folder: URL
    init(folder: URL = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/" + Build.host)) {
        self.folder = folder
    }

    func withLock<T>(_ work: () async throws -> T) async throws -> T {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        let fd = open(folder.appendingPathComponent("account.lock").path, O_CREAT | O_RDWR | O_NOFOLLOW | O_CLOEXEC, 0o600)
        guard fd >= 0 else { throw Failure.locked }
        defer { close(fd) }
        let limit = Date().addingTimeInterval(15)
        while flock(fd, LOCK_EX | LOCK_NB) != 0 {
            guard errno == EWOULDBLOCK, Date() < limit else { throw Failure.busy }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        try Task.checkCancellation()
        return try await work()
    }
}
