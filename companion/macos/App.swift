import SwiftUI

@main
struct EntryPoint {
    @MainActor static func main() async {
        let args = CommandLine.arguments
        guard let executable = Bundle.main.executableURL else { return }
        let registration = Registration(executable: executable)
        if args.count == 1 || args[1].hasPrefix("-psn_") || args[1].hasPrefix("-NS") {
            CompanionApp.main()
            return
        }
        // Headless startup must never construct a window or prompt for credentials.
        signal(SIGPIPE, SIG_IGN)
        alarm(30)
        let speech = Speech(vault: Keychain(), registration: registration)
        await Host.run(verify: {
            try registration.verifyLaunch(args)
            guard PronuntiaDisableKeychainUI() else { throw Failure.locked }
        }, revision: speech.revision, perform: { try await speech.perform($0, revision: $1, op: $2) })
    }
}

private final class Delegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

private struct CompanionApp: App {
    @NSApplicationDelegateAdaptor(Delegate.self) private var delegate
    var body: some Scene {
        Window("Pronuntia Companion", id: "settings") { SettingsView() }
            .windowResizability(.contentSize)
    }
}

private extension Provider {
    var title: String {
        switch self {
        case .azure: return "Azure Speech"
        case .google: return "Google Cloud TTS"
        case .openai: return "OpenAI"
        }
    }
}

private extension Failure {
    var explanation: String {
        switch self {
        case .launcher: return "Check the app location and Firefox registration. An unrelated file cannot be replaced."
        case .locked: return "Unlock your default keychain and allow access to the saved item."
        case .missing: return "Add this provider first."
        case .replaced: return "The credential changed. Select Retry to check the saved account again."
        case .version: return "Install matching versions of Pronuntia and the companion."
        case .rejected: return "Check the credential, project or region and try again."
        case .voice: return "The default voice is unavailable for this account."
        case .auth: return "Authentication failed. Check your key or sign in again."
        case .access: return "Check service access, the project, region or model permissions."
        case .busy: return "The account is busy or rate limited. Try again later."
        case .quota: return "Check the account balance and project spending limit."
        case .network, .providerTimeout: return "Check your connection and try again."
        case .invalidProtocol, .audio, .service, .provider: return "The provider did not return a usable response."
        }
    }
}

private typealias ViewState<Value> = SwiftUI.State<Value>

private struct SettingsView: View {
    private let registration = Registration(executable: Bundle.main.executableURL!)
    private let vault = Keychain()
    private let accountLock = AccountLock()
    @ViewState private var provider = Provider.openai
    @ViewState private var connected = false
    @ViewState private var savedRevision: String?
    @ViewState private var unavailable = false
    private var saved: Bool { savedRevision != nil }
    @ViewState private var secret = ""
    @ViewState private var location = ""
    @ViewState private var clientID = ""
    @ViewState private var task: Task<Void, Never>?
    @ViewState private var feedback = ""
    @ViewState private var failed = false
    @ViewState private var removing = false
    @ViewState private var replacing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Image(systemName: "waveform.circle.fill").font(.system(size: 42)).foregroundStyle(.green)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Pronuntia").font(.system(size: 27, weight: .semibold, design: .serif))
                    Text("Cloud voices for Firefox").foregroundStyle(.secondary)
                }
            }
            GroupBox {
                HStack {
                    Label(connected ? "Registered for Firefox" : "Firefox setup",
                          systemImage: connected ? "checkmark.circle" : "puzzlepiece.extension")
                    Spacer()
                    Button(connected ? "Disconnect" : "Connect to Firefox") {
                        submit {
                            if connected { try registration.remove() } else { try registration.install() }
                            connected.toggle()
                            feedback = connected ? "Connected. Add a provider, then select it in Firefox." :
                                "Registration removed. Saved credentials remain in Keychain."
                        }
                    }
                }.padding(7).disabled(task != nil)
            }
            Picker("Provider", selection: $provider) {
                ForEach(Provider.allCases) { p in Text(p.title).tag(p) }
            }.disabled(task != nil).pickerStyle(.segmented).labelsHidden().accessibilityLabel("Provider")
                .onChange(of: provider) { _ in refresh() }
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(provider.title).font(.headline)
                    Spacer()
                    Label(unavailable ? "Check saved account" : saved ? "Saved in Keychain" : "No credential saved",
                          systemImage: saved ? "lock.fill" : "key").foregroundStyle(.secondary)
                }
                if provider == .azure {
                    TextField("Resource region ID, such as westus2", text: $location)
                    SecureField("Azure Speech resource key", text: $secret)
                } else if provider == .google {
                    TextField("Google Cloud project ID", text: $location)
                    TextField("Desktop OAuth client ID", text: $clientID)
                    SecureField("Desktop client secret, if supplied", text: $secret)
                    Text("Google requests the Cloud Platform scope. This can grant broad access to your cloud resources. Pronuntia uses it for Text-to-Speech. Sign in in your browser.")
                        .font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                } else {
                    SecureField("OpenAI API key", text: $secret)
                }
                HStack {
                    Button(provider == .google ? (saved ? "Sign in again" : "Sign in with Google") :
                            (saved ? "Replace" : "Add")) {
                        if saved { replacing = true } else { save() }
                    }.buttonStyle(.borderedProminent).disabled(!canSave)
                    if unavailable { Button("Retry") { refresh() } }
                    else { Button("Test") { test() }.disabled(!saved) }
                    Spacer()
                    Button("Remove", role: .destructive) { removing = true }.disabled(!saved)
                }
                Text("Test checks your account online without speech. Reset in Firefox switches to Local. Remove deletes the saved credential from Keychain.")
                    .font(.caption).foregroundStyle(.secondary)
            }.disabled(task != nil).textFieldStyle(.roundedBorder).controlSize(.large)
            Divider()
            HStack(alignment: .top) {
                if task != nil { ProgressView().controlSize(.small) }
                Text(feedback.isEmpty ? "Choose Use Mac companion in Pronuntia’s Firefox settings. You can then close this window." : feedback)
                    .foregroundColor(failed ? .red : .secondary)
                    .frame(maxWidth: .infinity, minHeight: 38, alignment: .topLeading)
                    .fixedSize(horizontal: false, vertical: true)
                if task != nil { Button("Cancel") { task?.cancel() } }
            }
        }
        .padding(24).frame(width: 498)
        .onAppear { connected = (try? registration.installedPath()) == registration.path; refresh() }
        .onDisappear { task?.cancel(); secret = "" }
        .alert("Remove \(provider.title) from Keychain?", isPresented: $removing) {
            Button("Remove", role: .destructive) {
                submit {
                    guard let savedRevision else { throw Failure.missing }
                    try await accountLock.withLock { try vault.remove(provider, revision: savedRevision) }
                    display(nil)
                    feedback = "Removed. Select Local in Firefox or add another provider."
                }
            }
            Button("Cancel", role: .cancel) {}
        }
        .alert("Replace the saved \(provider.title) account?", isPresented: $replacing) {
            Button("Replace") { save() }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Confirm the new account in Firefox before you play a name.") }
    }

    private var canSave: Bool {
        if unavailable { return false }
        if provider == .google { return !clientID.isEmpty && !location.isEmpty }
        return !secret.isEmpty && (provider == .openai || !location.isEmpty)
    }

    // Keep only non-secret fields and the revision the user actually saw.
    private func display(_ item: Credential?, unavailable: Bool = false) {
        secret = ""
        location = item?.location ?? ""
        clientID = item?.clientID ?? ""
        savedRevision = item?.revision
        self.unavailable = unavailable
    }

    private func refresh() {
        feedback = ""
        failed = false
        do {
            display(try vault.load(provider))
        } catch Failure.missing {
            display(nil)
        } catch {
            failed = true
            display(nil, unavailable: true)
            feedback = Failure.locked.explanation
        }
    }

    private func submit(_ work: @escaping @MainActor () async throws -> Void) {
        guard task == nil else { return }
        failed = false
        task = Task { @MainActor in
            defer { task = nil }
            do { try await work() }
            catch {
                let issue = (error as? Failure) ?? .network
                if issue == .locked || issue == .replaced || issue == .missing {
                    display(nil, unavailable: true)
                }
                failed = !Task.isCancelled
                feedback = Task.isCancelled ? "Cancelled." : issue.explanation
            }
        }
    }

    private func save() {
        let expected = savedRevision
        let input = secret.trimmingCharacters(in: .whitespacesAndNewlines)
        let item = Credential(secret: provider == .google ? "pending" : input,
                              location: location.trimmingCharacters(in: .whitespacesAndNewlines),
                              clientID: clientID.trimmingCharacters(in: .whitespacesAndNewlines),
                              clientSecret: provider == .google ? input : "")
        secret = ""
        submit {
            feedback = provider == .google ? "Finish signing in with Google in your browser." : "Saving…"
            let record = provider == .google ? try await OAuth.authorize(item) : item
            try await accountLock.withLock { try vault.save(record, for: provider, replacing: expected) }
            display(record)
            feedback = "Saved. In Firefox, select \(provider.title) and choose Use Mac companion."
        }
    }

    private func test() {
        submit {
            feedback = "Checking \(provider.title)…"
            guard let savedRevision else { throw Failure.missing }
            let speech = Speech(vault: vault)
            guard case .ready = try await speech.perform(provider, revision: savedRevision, op: Operation(check: provider))
            else { throw Failure.invalidProtocol }
            feedback = "\(provider.title) accepted the check. No speech requested."
        }
    }
}
