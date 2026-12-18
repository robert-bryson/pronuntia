import Foundation

// Compiled only into the isolated test host. No Keychain or provider implementation.
@main
struct Fixture {
    static func main() async {
        let args = CommandLine.arguments
        let registration = Registration(executable: URL(fileURLWithPath: args[0]))
        if args.count == 2 && args[1] == "--registration-path" {
            print(registration.path)
            return
        }
        await Host.run(verify: {
            guard args.count == 3, args[2] == Build.extensionID else { throw Failure.launcher }
            if args[1] != "fixture.json" {
                try registration.verifyLaunch(args)
            }
        }, revision: { _ in "9bf5b0ec-e4c0-436c-b46d-a98377fd7288" }, perform: { _, _, op in
            if op.text == nil { return .ready }
            if op.text == "Wait for disconnect" { try await Task.sleep(nanoseconds: 30_000_000_000) }
            return .audio(Data(repeating: 4, count: Build.maxBytes))
        })
    }
}
