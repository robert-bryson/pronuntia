export function safeReference(value: string) {
  if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value) || /[\\\s\p{Cc}]/u.test(value)) return false
  try {
    // Parse before checking for IP literals. URL canonicalizes numeric IPv4
    // aliases and converts international domain names to ASCII.
    const host = new URL(value).hostname.replace(/\.$/, '')
    if (/^[\d.]+$/.test(host) || host.length > 253 || /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(host)) return false
    const labels = host.split('.')
    return labels.length > 1 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  } catch { return false }
}
