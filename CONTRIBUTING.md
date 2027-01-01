# Contributing to Traverse

Read [AGENTS.md](AGENTS.md), the [product contract](docs/spec.md) and [runtime ownership](docs/architecture.md). Identify whether your change targets the [source preview](docs/cross-layer.md) or an existing web adapter. Keep the qualified 0.2.0 archive and historical evidence intact.

- For a regression, provide the smallest synthetic behavior, failing layer, expected contract and actual mismatch path. Remove user data, field contents, raw observations and driver errors.
- Keep the runtime dependency-free ESM. Consumers supply their own Vitest, browser and optional executor. Reuse typed contracts and preserve cancellation, bounded operations and cleanup of the owned context.
- For UI changes, show how a deterministic locator establishes the outcome. Keep replay opt-in and limited to verified actions.
- For documentation, check links and run `git diff --check`. For a JS edit, syntax-check the affected file with `node --check path/to/file.js`. For new runner, backend, browser or infrastructure checks, describe the proposed scope and obtain the applicable approvals in [AGENTS.md](AGENTS.md). Keep closed acceptance results unchanged.

Include the exact reviewed revision, checks performed and any remaining gaps in the pull request. Contributions follow the existing [MIT license](LICENSE).
