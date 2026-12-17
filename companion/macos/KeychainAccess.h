#pragma once
#include <Security/Security.h>

// The ad hoc app uses the file-based keychain. SecItem has no way to pick
// the user-domain default or silence file-keychain UI without these APIs.
// Keep this compatibility boundary out of the rest of the Swift code.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
static inline CFTypeRef _Nullable PronuntiaCopyUserKeychain(void) CF_RETURNS_RETAINED {
    SecKeychainRef file = NULL;
    if (SecKeychainCopyDomainDefault(kSecPreferencesDomainUser, &file) != errSecSuccess) return NULL;
    return file;
}

static inline bool PronuntiaDisableKeychainUI(void) {
    return SecKeychainSetUserInteractionAllowed(false) == errSecSuccess;
}
#pragma clang diagnostic pop
