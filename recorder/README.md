# Traverse Recorder

Turn a browser bug into a Vitest test you can run after closing Chrome.
Review the actions, pick an observable outcome, then confirm the failure on
the broken version and a pass on the fix.

## Move from Tracelet

**Export your workflows and videos before removing the old extension.**
Chrome may assign a different extension ID when you load a new directory.
Its local library can therefore be empty even in the same profile.

1. In Tracelet, download **Workflow JSON** for each task. Save the WebM
   separately if you need it. Keep the originals until you verify the import.
2. Open **Your library → Import a workflow** in Traverse Recorder. Choose the
   original `.tracelet.json` file (v1, up to 4 MiB). Each import adds a new item
   and runs no actions. Markdown and video are separate exports.
3. Check the step order and targets. The v1 format carries neither video nor a
   recording completeness flag. Treat imports as unverified. Any test needs a
   fresh review and its own expected outcome.

The [original Tracelet source and history](https://github.com/alvarovillalbaa/tracelet/tree/6238ae52c1e5b3f41a0323fd8b93738ce86e5eb0)
and its [MIT license](LICENSE) are preserved. The toolbar, library, deliberate
replay and WebM export remain available independently of test generation.

## Install the extension

In Chrome 116 or newer, open `chrome://extensions`, enable **Developer mode**,
then choose **Load unpacked** and select [recorder/extension](extension) in
the Traverse checkout. Pin **Traverse Recorder**. For a packaged copy, unzip
the archive and select its `traverse-recorder` folder. There is no build or
sign-in step. The extension is separate from the npm package.

## Reproduce a serializer bug

Use Node 24.21+ and a checkout containing Recorder. Start in the repository
root in terminal one. This demo binds only to the loopback interface.

```sh
node recorder/demo/server.mjs --broken
```

Open [the test page](http://127.0.0.1:4177/) and follow these steps.

1. Choose **Start recording** in the toolbar popup. Enter a sample project
   name, then click **Review**. The page shows `pending`. Stop with the
   in-page control or the popup.
2. Check for one fill and one click. If you edit the checklist, save it.
   Choose **Create regression** and name the test `Review the project`.
   Keep the fixture path `/`. Confirm the label `Project` and button `Review`.
3. Set the outcome to **Test ID** `state`, **Has exact text** `reviewed`.
   Choose **Preview test** and review the code. Approve the actions and
   download `recorded.test.ts`. Edits revoke approval. Closing the dialog
   discards the authoring draft. The saved recording stays in your library.

In terminal two, from the repository root, prepare a disposable test project.
This example installs Vitest, Playwright and its Chromium build explicitly.
An existing project with those tools can use the generated file directly
with this version of Traverse.

```sh
repo="$PWD"
suite="$(mktemp -d)"
cp recorder/demo/checklist.ts recorder/demo/layers.test.ts "$suite/"
cd "$suite"
printf '{"private":true,"type":"module"}\n' > package.json
npm install --no-save --ignore-scripts --package-lock=false "$repo" playwright@1.64.1 vitest@4.0.16
./node_modules/.bin/playwright install chromium --no-shell
cp "$HOME/Downloads/recorded.test.ts" .
export TRAVERSE_BASE_URL=http://127.0.0.1:4177
export TRAVERSE_FIELD_1=synthetic-project
./node_modules/.bin/vitest run recorded.test.ts layers.test.ts
```

Adjust the download path if needed. The first run should exit with code 1.
The [three companion checks](demo/layers.test.ts) exercise the rule, the
service and the HTTP response. The recording supplies only the UI test.

| Server | Unit | Integration | HTTP | Downloaded UI test |
| --- | --- | --- | --- | --- |
| `--broken` | Pass | Pass | Fail at `$.state` | Fail on the output text |
| Default | Pass | Pass | Pass | Pass |

Narrow the failure to the HTTP response. This command launches no browser.

```sh
./node_modules/.bin/vitest run layers.test.ts -t '\[api\]$'
```

The [server](demo/server.mjs) returns HTTP 200 in both modes. Only the broken
serializer replaces the reviewed state with `pending`. In terminal one, stop
the server with Ctrl+C and run `node recorder/demo/server.mjs` without the flag.
In terminal two, rerun the same tests without editing the downloaded file.

```sh
./node_modules/.bin/vitest run recorded.test.ts layers.test.ts
```

## Recording and export limits

- Capture covers a single top-level document. Navigation stops recording.
  Limits are five minutes, 100 MiB or 500 actions. There is no microphone or
  audio. **Video includes visible page content.** Use synthetic data. Changing
  a task or deleting a step does not redact the video.
- IndexedDB is local to the extension and profile. There is no remote service,
  telemetry or automated upload. JSON and Markdown can contain paths, selectors,
  labels and notes. Review them before sharing.
- The extension still supports **Use this tab for tasks** on the original
  origin and path. Each approved action dispatches once. Check the actual
  result on the page. A site may change data in response to a click.
- Export requires 1–20 supported actions. Native button clicks, common
  button-role elements, text, search, URL and number inputs and textareas
  can produce a test. Resolve manual steps separately. Selects, checkboxes,
  radio buttons and incomplete recordings need a different test or a new
  capture. No unsupported step is silently dropped by the generator.
- Review each exact role and name, label, text or test ID. Replace private
  labels. Expected text and values are literals in the test. Visibility and
  count checks are available too. Field inputs use `TRAVERSE_FIELD_N`, where
  N is the one-based action number. No typed field value, raw CSS selector,
  recording title, original URL, notes or video is copied automatically.
- The generated test requires an explicit HTTP(S) loopback origin. Use
  a disposable fixture with no third-party effects. The origin check does
  not isolate the network. The test starts its own browser and closes it
  after the run. Vitest owns the verdict. The extension never executes the
  downloaded code, and recordings never seed Traverse's verified replay cache.

## Maintainer checks

From the repository root, the first three commands need only Node.

```sh
node recorder/scripts/check.mjs
node --experimental-vm-modules --test recorder/tests/*.test.mjs
node recorder/scripts/package.mjs
```

The packager writes a deterministic ZIP and `integrity.json` under
`recorder/artifacts/`. Only the extension files and license are packaged.

To exercise the full journey, use a disposable Linux runner with Xvfb,
xdotool and Chromium system dependencies. Install the same Vitest and
Playwright versions in the checkout for this opt-in test.

```sh
npm install --no-save --ignore-scripts --package-lock=false playwright@1.64.1 vitest@4.0.16
./node_modules/.bin/playwright install chromium --no-shell
xvfb-run -a -s '-screen 0 1600x1100x24' node recorder/tests/journey.mjs
```

The [journey](tests/journey.mjs) uses a fresh profile and a real toolbar
shortcut. It checks capture, video decoding, review, export and v1 import,
then runs the downloaded file in an isolated consumer without the extension.
It also checks an API-only reproduction and the fixed fixture.
See the [verification record](../docs/results/2027/01-02/recorder.md) for
the exact environment, results and limits.
