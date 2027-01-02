# Traverse Recorder acceptance · 2 January 2027

[Run 53279381483](https://github.com/alvarovillalbaa/traverse/actions/runs/53279381483)
passed on [bdfb166](https://github.com/alvarovillalbaa/traverse/commit/bdfb1667d0d702265adc3d61e09351606c60d513).
The [temporary workflow](https://github.com/alvarovillalbaa/traverse/blob/bdfb1667d0d702265adc3d61e09351606c60d513/.github/workflows/recorder-check.yml)
ran on Ubuntu 24.04 with Node 24.21.0, Playwright 1.64.1, Chromium 156.0.8078.4,
Xvfb, xdotool and Vitest 4.0.16. It had read-only repository access. The workflow
was removed from the proposed changes after verification.

## Observations

- All 40 Recorder Node checks passed. The static check verified the extension
  manifest, local resources and module boundaries.
- The [journey](../../../../recorder/tests/journey.mjs) loaded the unpacked
  extension into a new profile, opened the real toolbar popup via a keyboard
  shortcut, started tab capture, filled a field and clicked Review. The workspace
  decoded video with nonzero dimensions. Saved edits survived a reload.
- The author supplied an outcome, reviewed the test and downloaded its exact
  preview. The check rejected incomplete input, cleared approval after an edit,
  reproduced identical code from v1 JSON, and blocked a stale approval after
  a second window saved a change. The recorded field canary and original
  origin were absent from the source.
- After closing the recording profile, Vitest ran the downloaded test with a
  different synthetic field value in a disposable consumer. The harness
  checked which tests ran, their failure codes and the requests received by
  the fixture. The three lower-layer tests were authored independently.

| Run | Unit | Integration | API | Generated UI |
| --- | --- | --- | --- | --- |
| Serializer defect | Pass | Pass | `assertion_failed` | `assertion_failed` |
| Narrow reproduction | Skipped | Skipped | `assertion_failed` | Unselected |
| Fixed serializer | Pass | Pass | Pass | Pass |

A separate local Vitest check reproduced the API mismatch at `$.state`.
TypeScript 5.9.3 checked a matching generated example and the companion
tests under strict mode with library declarations skipped. A non-loopback
base URL failed before browser startup. Local Chromium startup was blocked
by the workspace's socket restrictions. The real browser evidence above
comes from GitHub Actions.

The 16-member ZIP was 105,381 bytes. Two local builds and CI produced
SHA-256 `63d91c4bb36c496d5f7b233c7d8bdb4147761b490b8a60480ba23deef1db331b`.
The ZIP contains extension source and license only.

The [initial run](https://github.com/alvarovillalbaa/traverse/actions/runs/53278892980)
covered a smaller fixture. Both runs concern short, synthetic, single-document
Linux journeys. Neither validates macOS permissions, long recordings, the Chrome
Web Store, third-party sites, arbitrary imported workflows or any speedup.
The [original Tracelet evidence](https://github.com/alvarovillalbaa/tracelet/tree/6238ae52c1e5b3f41a0323fd8b93738ce86e5eb0/docs/results/2026/11-05)
applies only to its own revisions.
