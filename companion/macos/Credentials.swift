import Foundation
import Security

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

    func renewed(with token: String) -> Credential {
        Credential(secret: token, location: location, clientID: clientID, clientSecret: clientSecret, revision: revision)
    }

    func validate(_ provider: Provider) throws {
        guard UUID(uuidString: revision) != nil else { throw Failure.rejected }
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
    func save(_ item: Credential, for provider: Provider, replacing revision: String?) throws
}

// Scope reads to the user's default file-based keychain. A replacement or
// deletion must match the reviewed revision and target a single persistent ref.
struct Keychain: Vault {
    struct Backend {
        var userFile: () -> AnyObject? = { PronuntiaCopyUserKeychain() }
        var copy = SecItemCopyMatching
        var add = SecItemAdd
        var update = SecItemUpdate
        var delete = SecItemDelete
    }
    var backend = Backend()

    private func attributes(_ provider: Provider) -> Object {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Build.host,
         kSecAttrAccount as String: provider.rawValue]
    }

    private func read(_ provider: Provider) throws -> (credential: Credential, reference: Data) {
        guard let file = backend.userFile() else { throw Failure.locked }
        var query = attributes(provider)
        query[kSecMatchSearchList as String] = [file]
        query[kSecReturnData as String] = true
        query[kSecReturnPersistentRef as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = backend.copy(query as CFDictionary, &result)
        if status == errSecItemNotFound { throw Failure.missing }
        guard status == errSecSuccess, let row = result as? Object,
              let reference = row[kSecValuePersistentRef as String] as? Data, !reference.isEmpty,
              let data = row[kSecValueData as String] as? Data,
              let item = try? JSONDecoder().decode(Credential.self, from: data) else { throw Failure.locked }
        try item.validate(provider)
        return (item, reference)
    }

    func load(_ provider: Provider) throws -> Credential { try read(provider).credential }

    private func target(_ provider: Provider, revision: String) throws -> CFDictionary {
        let record = try read(provider)
        guard record.credential.revision == revision else { throw Failure.replaced }
        return [kSecClass as String: kSecClassGenericPassword, kSecMatchItemList as String: [record.reference]] as CFDictionary
    }

    func save(_ item: Credential, for provider: Provider, replacing revision: String?) throws {
        try item.validate(provider)
        let data = try JSONEncoder().encode(item)
        let status: OSStatus
        if let revision {
            let query = try target(provider, revision: revision)
            status = backend.update(query, [kSecValueData as String: data] as CFDictionary)
        } else {
            // Never convert a failed Add into a replacement.
            guard let file = backend.userFile() else { throw Failure.locked }
            var add = attributes(provider)
            add[kSecUseKeychain as String] = file
            add[kSecValueData as String] = data
            status = backend.add(add as CFDictionary, nil)
        }
        if status == errSecDuplicateItem || status == errSecItemNotFound { throw Failure.replaced }
        guard status == errSecSuccess else { throw Failure.locked }
    }

    func remove(_ provider: Provider, revision: String) throws {
        let status = backend.delete(try target(provider, revision: revision))
        guard status == errSecSuccess else { throw Failure.locked }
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
