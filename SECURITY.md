# Security policy

Market Regime is a single-user local application. It has no application authentication layer and should remain bound to loopback. Read APIs expose your dataset; the local refresh endpoint starts a downloader. Cross-origin mutation checks are not a substitute for authentication on a public server.

## Supported versions and reports

Fixes target the current default branch and latest release. Older private snapshots and deployment configurations are not independently supported release lines.

For a sensitive vulnerability, use GitHub's **Security → Report a vulnerability** when available. If that option is unavailable, contact the maintainer through a private contact method listed on the GitHub profile; do not put exploit details, credentials or private data in a public issue. A public issue can request a private reporting channel without disclosing the vulnerability. No response-time SLA is promised.

Include the affected commit/version, minimal synthetic reproduction, impact and proposed mitigation. Remove personal paths, tokens, private repository content and provider datasets from attachments.

## Operator responsibilities

Keep dependencies updated, protect the host and credential helper, keep data/backups private and review provider permissions. The app does not store a provider login or Git token in its source configuration. Do not expose it directly on a public interface. If adapting it for remote access, supply and review authentication, transport protection and access controls separately.

`npm run audit:dependencies` explicitly queries the npm advisory service. `./scripts/verify.sh` uses synthetic data and does not query market-data providers. Source release archives exclude installed dependencies and market data. See [data policy](docs/data-policy.md).
