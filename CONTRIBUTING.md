# Contributing

Start with [QUICKSTART.md](QUICKSTART.md). Source-only setup is `./scripts/setup.sh --skip-data`; no market-data account or private dataset is required for tests.

## Workflow

1. Open an issue describing a bug or proposed change; check existing issues first.
2. Create a focused branch, implement the change and update relevant documentation.
3. Run `npm run format`, then `./scripts/verify.sh`.
4. Open a pull request describing the trigger/problem, resulting behavior and validation.

The verification command checks formatting, TypeScript, unit tests, publication boundaries, local documentation links, production build and a synthetic production smoke test. CI runs the same command with Node 24 on Ubuntu. macOS/Linux are primary local targets; WSL2 is the documented Windows path.

## Model and data changes

Preserve causal information availability. Use trailing inputs, wait for pivot confirmation and keep forward evaluation labels out of detection. Add prefix/future-append and boundary tests where behavior changes. Separate application version from model version and update configuration identity when parameters change.

Use invented fixtures. Do not commit provider responses, real quote fixtures, numerical research dumps, private Git bundles, local config, credentials or market-data screenshots. Keep generated evidence in the separate private data checkout. The publication check covers current source and reachable history; a file deletion alone does not remove a dataset from history.

Use `npm run format` for formatting and the package lock for dependency changes. Document new environment variables, API changes and migration requirements. Keep unrelated refactoring out of a focused fix.

## License and conduct

Contributions to original code and documentation use the repository's Apache-2.0 license. Do not submit material you lack permission to contribute. Follow the [code of conduct](CODE_OF_CONDUCT.md). Be respectful, assume good intent and make reviews specific and reproducible. Harassment and disclosure of another person's private information are not acceptable. Security issues follow [SECURITY.md](SECURITY.md).
