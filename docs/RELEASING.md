# Releasing Market Regime

Releases distribute source code and documentation. They do not distribute market data, private configuration, `.next`, `node_modules`, empirical result dumps or screenshots. The npm package remains `private: true`; GitHub source releases are the intended distribution.

## Prepare a version

Update the application version in `package.json` and the lockfile with `npm version <version> --no-git-tag-version`. Keep the model version separate unless its rules/configuration also change. Add `docs/releases/v<version>.md` and update [CHANGELOG.md](../CHANGELOG.md) with features, breaking changes, migration and known limitations. Leave the date/release status unreleased until publication.

Review Apache licensing, third-party notices and the [data boundary](data-policy.md). Commit the intended source changes. The release script requires a clean working tree so the archive and verification refer to the same committed source.

```sh
./scripts/release.sh
```

This runs the full verification command, then writes ignored `dist/` artifacts:

- `market-regime-<version>.tar.gz`: `git archive HEAD` of tracked source, including license and docs.
- `SHA256SUMS`: SHA-256 for the source archive.
- `release-manifest.json`: version, exact commit, license and data/dependency exclusion declarations.
- `DEPENDENCY_LICENSES.json`: declared licenses of locked direct/transitive/development packages.
- `RELEASE_NOTES.md`: the version's prepared notes.

The normal command does not create/push a tag, create a release, change visibility or contact a market-data provider. CI runs the same source checks, build and synthetic smoke on pushes and pull requests.

## Prepare a GitHub draft explicitly

With GitHub CLI installed/authenticated and the intended origin configured:

```sh
./scripts/release.sh --draft
```

This repeats verification, packages source, creates the matching annotated version tag if absent, pushes that tag and creates or updates a **draft** GitHub release. An existing tag pointing elsewhere or an already published release is not overwritten. Review the draft, artifacts, release notes and repository visibility before choosing to publish it. This script never changes repository visibility or publishes the draft automatically.

## Publication caveat for this repository's earlier history

Earlier application history was rewritten to exclude datasets and a private prototype archive. Old GitHub objects/caches may still be addressable by hash even when ordinary clones are clean. Publishing source artifacts or a new repository imported solely from the cleaned history avoids relying on server-side garbage collection of the original private repository. Do not change the old repository's visibility on the assumption that a history rewrite erased every cached object.

No script grants provider acquisition, display, derived-data or redistribution rights. A public hosted dashboard requires a separate data-rights and access-control decision. These source release checks do not establish trading efficacy.
