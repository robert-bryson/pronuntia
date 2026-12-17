import Foundation
import Security

struct Registration {
    let path: String
    let folder: URL
    private var file: URL { folder.appendingPathComponent(Build.host + ".json") }
    private let fm = FileManager.default

    init(executable: URL, home: URL = FileManager.default.homeDirectoryForCurrentUser) {
        path = executable.standardizedFileURL.path
        folder = home.appendingPathComponent("Library/Application Support/Mozilla/NativeMessagingHosts")
    }

    private func manifest(_ executable: String) -> Object {
        ["name": Build.host, "description": "Pronuntia Companion for Firefox", "type": "stdio",
         "path": executable, "allowed_extensions": [Build.extensionID]]
    }

    // Permit repair after the app moves. Refuse symlinks, other owners and other host registrations.
    func installedPath() throws -> String? {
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
              NSDictionary(dictionary: saved).isEqual(to: manifest(previous)) else { throw Failure.launcher }
        return previous
    }

    func install() throws {
        guard path.hasSuffix("/Contents/MacOS/Pronuntia"), !path.contains("/AppTranslocation/"),
              fm.isExecutableFile(atPath: path) else { throw Failure.launcher }
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let previous = try installedPath()
        let data = try JSONSerialization.data(withJSONObject: manifest(path), options: [.prettyPrinted, .sortedKeys])
        let temporary = folder.appendingPathComponent(UUID().uuidString)
        defer { try? fm.removeItem(at: temporary) }
        try data.write(to: temporary, options: .withoutOverwriting)
        try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: temporary.path)
        guard try installedPath() == previous else { throw Failure.launcher }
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
