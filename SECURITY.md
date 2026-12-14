# Security policy

X1 is an educational project and is not intended to handle real riders' or drivers' location data.

## Reporting a vulnerability

Please do not disclose a suspected vulnerability in a public issue. Use GitHub's **Report a vulnerability** feature on the [Security tab](https://github.com/0xMudit/x1-realtime-tracking/security/advisories/new) with the affected component, impact, and reproduction steps. We aim to acknowledge reports within five business days and coordinate a fix and disclosure with the reporter.

## Sensitive data

Do not submit credentials, private keys, tokens, or real personal location traces. Use synthetic routes. If sensitive data is accidentally committed, report it privately; removing a visible file does not invalidate an exposed credential, so rotate it immediately.

## Current limitations

The local demo does not authenticate trip ownership or subscriber access, has no TLS termination, and stores trip state in process memory. Do not expose it to the public internet or use it with real location data.
