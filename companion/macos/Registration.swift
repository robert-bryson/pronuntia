import Foundation
import Security
import CryptoKit

struct Registration {
    let path: String
    let folder: URL
    private var file: URL { folder.appendingPathComponent(Build.host + ".json") }
    private let fm = FileManager.default

    init(executable: URL, home: URL = FileManager.default.homeDirectoryForCurrentUser) {
        path = executable.standardizedFileURL.path
        folder = home.appendingPathComponent("Library/Application Support/Mozilla/NativeMessagingHosts")
    }

    private struct Installation: Equatable {
        let path: String
        let id: UUID?
    }

    private func manifest(_ executable: String, id: UUID?) -> Object {
        let description = "Pronuntia Companion for Firefox" + (id.map { " " + $0.uuidString } ?? "")
        return ["name": Build.host, "description": description, "type": "stdio",
         "path": executable, "allowed_extensions": [Build.extensionID]]
    }

    // Permit repair after the app moves. Refuse symlinks, other owners and other host registrations.
    private func installation() throws -> Installation? {
        var info = stat()
        if lstat(file.path, &info) != 0 {
            guard errno == ENOENT else { throw Failure.launcher }
            return nil
        }
        guard (info.st_mode & S_IFMT) == S_IFREG, info.st_uid == getuid(),
              info.st_mode & 0o022 == 0, info.st_size <= 16384,
              let data = try? Data(contentsOf: file), let saved = try? object(data),
              let previous = saved["path"] as? String, previous.hasPrefix("/"),
              previous.hasSuffix("/Contents/MacOS/Pronuntia"),
              let description = saved["description"] as? String else { throw Failure.launcher }
        let id = UUID(uuidString: String(description.suffix(36)))
        guard NSDictionary(dictionary: saved).isEqual(to: manifest(previous, id: id)) else { throw Failure.launcher }
        return Installation(path: previous, id: id)
    }

    func installedPath() throws -> String? { try installation()?.path }

    // Keep the wire format opaque. A new registration invalidates saved browser
    // consent, even when the same Keychain record survives a disconnect.
    func revision(_ credential: String) throws -> String {
        guard let current = try installation(), current.path == path else { throw Failure.launcher }
        guard let id = current.id else { return credential } // Existing 0.8.0 manifest.
        let digest = SHA256.hash(data: Data((id.uuidString + credential).utf8))
        return digest.withUnsafeBytes { UUID(uuid: $0.loadUnaligned(as: uuid_t.self)).uuidString }
    }

    func install() throws {
        guard path.hasSuffix("/Contents/MacOS/Pronuntia"), !path.contains("/AppTranslocation/"),
              fm.isExecutableFile(atPath: path) else { throw Failure.launcher }
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let previous = try installation()
        if previous?.path == path { return }
        let data = try JSONSerialization.data(withJSONObject: manifest(path, id: UUID()), options: [.prettyPrinted, .sortedKeys])
        let temporary = folder.appendingPathComponent(UUID().uuidString)
        defer { try? fm.removeItem(at: temporary) }
        try data.write(to: temporary, options: .withoutOverwriting)
        try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: temporary.path)
        guard try installation() == previous else { throw Failure.launcher }
        if previous == nil {
            try fm.moveItem(at: temporary, to: file)
        } else if rename(temporary.path, file.path) != 0 { throw Failure.launcher }
    }

    func remove() throws {
        guard let current = try installedPath() else { return }
        guard current == path else { throw Failure.launcher }
        try fm.removeItem(at: file)
    }

    func verifyLaunch(_ arguments: [String]) throws {
        guard arguments.count == 3, arguments[1] == file.path, arguments[2] == Build.extensionID,
              try installedPath() == path else { throw Failure.launcher }
        // Arguments alone cannot prove that Firefox launched this process.
        let parent = getppid()
        var code: SecCode?
        var requirement: SecRequirement?
        let attributes = [kSecGuestAttributePid as String: NSNumber(value: parent)] as CFDictionary
        let rule = #"anchor apple generic and identifier "org.mozilla.firefox" and certificate leaf[subject.OU] = "43AQ936H96""#
        guard parent > 1,
              SecCodeCopyGuestWithAttributes(nil, attributes, [], &code) == errSecSuccess, let code,
              SecRequirementCreateWithString(rule as CFString, [], &requirement) == errSecSuccess, let requirement,
              SecCodeCheckValidity(code, [], requirement) == errSecSuccess, parent == getppid()
        else { throw Failure.launcher }
    }
}
