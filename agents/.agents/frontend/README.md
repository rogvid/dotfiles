---
name: frontend-kit
description: How Hugin starts a frontend development or frontend review worker with the Chrome DevTools MCP server and the Skill-call log, what the three pieces in this folder do, the Impeccable trial skill, and how to move the pins. Read before starting such a worker or changing the kit.
---

# Frontend kit

Frontend development and frontend review workers get three things no other session gets:

| Piece | What it is | Pinned by |
| --- | --- | --- |
| `mcp.json` | The Chrome DevTools MCP server, started by `chrome-devtools-mcp-pinned` | `chrome-devtools-mcp` 1.14.0 in `package-lock.json` here, sha512 integrity included |
| `settings.json` | A PostToolUse hook on the Skill tool that runs `agent-skill-log` | this repo |
| The skills | `gemini-frontend-design`, `ux-usability-foundations` and `modern-web-guidance` (guides only, see below), vendored like `hallmark` | each skill's `UPSTREAM` file names its commit |

The skills are global, in `~/.agents/skills`, because a skill costs nothing until it is invoked.
The server and the hook are not: only the launch line below passes them.

## Starting a frontend worker

This is the line Hugin uses, with the brief in a file as the agent-sidebar skill describes:

```bash
launch="claude --mcp-config ~/.agents/frontend/mcp.json --settings ~/.agents/frontend/settings.json -- \"\$(cat $brief)\""
worker=$(agent-sidebar-tmux spawn "$TMUX_PANE" "design/<topic>" "$launch")
```

Keep the `--` before the brief: `--mcp-config` takes any number of files, and would read the brief as one more.
The brief names each skill the worker must invoke and says "invoke each named skill through the Skill tool before starting" (the `web-app-stack` skill, "Then the look", has the rest of the process).

## The DevTools server

`chrome-devtools-mcp-pinned` starts the pinned server with `--isolated --headless --no-usage-statistics --no-performance-crux` and the environment variables that turn off usage statistics and update checks.
Its header lists what each one stops, with the file in the server's source that does the sending.
The browser is Chrome for Testing's headless shell from `~/.cache/ms-playwright`: Google Chrome, and even full Chrome for Testing, call Google on their own while the server runs, and the headless shell has none of those services.
Set `CHROME_DEVTOOLS_MCP_BROWSER` to use another headless shell.

`agent-setup` installs the server with `npm ci --ignore-scripts` into `~/.local/share/frontend-kit`, so nothing is fetched when a worker starts it.
By hand: `chrome-devtools-mcp-pinned --install`.

`scripts/check-devtools-quiet` in this repo proves the server is quiet.
It runs it as a worker does, drives a real session against a local page (snapshot, a measurement, a screenshot, a performance trace, a Lighthouse audit), and logs the network three ways: Chrome's own NetLog, every connection the server's node makes, and the OS socket table of the whole process tree.
It exits 0 only when all three show nothing but loopback.
The one thing it lists apart is Chromium's IPv6 reachability probe, a UDP connect to `[2001:4860:4860::8888]:443` that sends no packet.

## The Skill-call log

Every Skill tool call of a frontend worker adds one line to `~/.local/state/claude-skill-calls.tsv`:

```text
2026-12-12T09:14:03Z	51f24a41-2ec6-40b5-830b-c90831ae1c3a	gemini-frontend-design
```

Time in UTC, session id, skill name, and nothing else.
The hook is async and `agent-skill-log` is pure bash, so it neither blocks nor slows the call, and it never fails one.
To check a worker's report, find its session id in `~/.claude/projects/<project>/` and compare its "skills invoked" list with `grep <session-id> ~/.local/state/claude-skill-calls.tsv`.
`scripts/tests/test-skill-log` feeds real recorded hook input through the hook as `settings.json` declares it.

## Moving a pin

- A skill: `scripts/vendor-skill <skill> <commit-sha>`, then read `git diff` of the skill before committing, as for any third-party code.
  For `modern-web-guidance`, follow its own steps below.
- The server: change the version in `package.json`, run `npm install --package-lock-only --ignore-scripts` here, read what the new version sends out (its README and `out/Default/gen/src`), then run `chrome-devtools-mcp-pinned --install` and `scripts/check-devtools-quiet`.
  Pick a release at least two weeks old, as `mise.toml` does for tools.

## modern-web-guidance

`modern-web-guidance` (GoogleChrome/modern-web-guidance) is installed as its guides only, with a SKILL.md of our own.
Upstream's code, its SKILL.md included, is Apache-2.0 (`LICENSE`); its guides are CC BY 4.0, which `NOTICE` states with the attribution upstream asks for.
Upstream's SKILL.md has the agent run `npx -y modern-web-guidance@latest search|retrieve` for every search, so it fetches unpinned code at each use.
That CLI (npm 1.0.4) also sends each search query, the guide ids it returns, the agent's name and the OS to `play.googleapis.com` unless `DISABLE_TELEMETRY=1`.
Our copy keeps the upstream skill's name and guidance and has the agent find the guides with `rg` and read them as files.

`scripts/vendor-skill modern-web-guidance <commit-sha>` does the copy:

- It copies only `skills/modern-web-guidance/guides/`, and stops if anything in it is not a Markdown file.
- It keeps the SKILL.md and NOTICE already in the repo and never takes upstream's; it stops if upstream starts shipping a NOTICE of its own, to be merged into ours by hand.
- The guides point to each other with ``(via `npx -y modern-web-guidance@latest retrieve "<id>"`)``; it rewrites each to the other guide's local path, and stops on an id that matches no guide or two.
- A guide that tells the reader to `see` a `.md.txt` page (a page written for agents to fetch) is rewritten to say a person can read it in a browser and an agent should not fetch it; any other `.md.txt` link stops the copy.
- Each changed guide gets a first line saying what changed, as CC BY 4.0 asks of changed material.
- It copies the repository's `LICENSE` (Apache-2.0, for the SKILL.md we adapted) in next to the guides.
- It runs `scripts/tests/test-skill-offline` on the copy, and leaves the old one in place if that fails.

`scripts/tests/test-skill-offline` fails on any `npx` or other package runner, any call of the CLI (`modern-web-guidance@<version>`, a subcommand, `modern-web.mjs`, `legacy-scan`), the telemetry host, `curl` or `wget`, any URL in the SKILL.md, any file but the SKILL.md, `UPSTREAM`, `LICENSE`, `NOTICE` and Markdown guides, and a skill folder with no guides at all.
URLs and `npm install` lines inside the guides' code samples are code for the app being built and are allowed.
Run with no arguments, it also proves it still catches upstream's own lines (`scripts/tests/fixtures/modern-web-guidance-upstream/SKILL.md`) and one made-up skill per rule.
Give it a path to check anything else, such as upstream's SKILL.md: it exits 1 and prints each finding as `path:line`.

### Moving to a newer upstream commit

1. See what changed: `gh api repos/GoogleChrome/modern-web-guidance/compare/<old>...<new> --jq '.files[] | "\(.status) \(.filename)"'`.
2. Read upstream's `skills/modern-web-guidance/SKILL.md` at the new commit in full (`gh api 'repos/GoogleChrome/modern-web-guidance/contents/skills/modern-web-guidance/SKILL.md?ref=<new>' -H 'Accept: application/vnd.github.raw'`).
   Carry any new guidance into our SKILL.md, without its CLI commands, and keep the line that says why ours differs.
3. Look for a new way in for code or the network: a file in the skill folder that is not a guide, a new CLI command or flag, a new kind of cross-reference in the guides that the rewrite does not know, and a changed `LICENSE`, a new `NOTICE`, or a change to the licence section of upstream's `README.md` (at 583b65a: code Apache-2.0, `guides/` CC BY 4.0, portions derived from MDN, W3C, WHATWG and IETF); carry any change into our `NOTICE`.
   If upstream ever ships the CLI's source in the repo, read its telemetry code again (in 1.0.4: `modern-web.mjs` lines 770-830 and `watchdog/main.js` lines 13 and 74 of the npm package).
4. Run `scripts/vendor-skill modern-web-guidance <new-commit-sha>`; it runs the offline test before it replaces anything.
   If the rewrite stops on a reference it does not know, teach `rewrite_guide_references` in `scripts/vendor-skill` the new form; never edit a guide by hand.
5. Read `git diff -- agents/.agents/skills/modern-web-guidance`, run `mise run test`, and commit.

## Impeccable (trial)

`impeccable` (pbakaus/impeccable, Apache-2.0) is vendored as a trial skill: it is in `~/.agents/skills` like the others, but no brief has to name it and `web-app-stack` does not make it mandatory.
It is upstream's `.claude/skills/impeccable` at the commit in its `UPSTREAM` file, with these changes:

- `scripts/impeccable` is our own launcher.
  Upstream's downloads the engine into `~/.impeccable/bin` the first time it runs, and its Windows twin `impeccable.cmd` is left out.
- Ours runs only the engine `agent-setup` installs (`impeccable-detect --install`, into `~/.local/share/design-checkers/impeccable/<version>`), for the `scripts/VERSION` next to it, and only while its sha256 matches `scripts/engine-checksums.txt`.
  `scripts/vendor-skill` copies those two files to `agents/.agents/design-checkers/impeccable/`, the pin `impeccable-detect` and `agent-setup` read, so the checker and the skill always run the same engine and the checker never depends on the skill.
- It sets every switch the engine has for the network: `DO_NOT_TRACK`, `IMPECCABLE_NO_TELEMETRY`, `IMPECCABLE_NO_UPDATE_CHECK`, `IMPECCABLE_NO_STALENESS_CHECK`, `IMPECCABLE_NO_SIGN_IN_OFFER`, `IMPECCABLE_NO_SWITCH_SYNC`, `IMPECCABLE_NO_TASTE`, and `IMPECCABLE_HOOK_DISABLED` for the edit hook.
- It gives the engine a home of its own, `~/.local/state/impeccable-skill/home`, because the engine keeps its seed salt, decision-page roots and caches in `$HOME/.impeccable`.
  It removes the caller's `IMPECCABLE_*`, `OPENAI_*` and harness-folder variables (`CLAUDE_CONFIG_DIR` and the rest), so the engine can reach no other server and no real harness settings.
- The browser is Playwright's headless shell, as for the DevTools server; with none installed, browser verbs fail instead of starting a Chrome that calls Google.
- It runs only the verbs on its allowlist and refuses every other one, whatever its arguments, with exit 3 and a line the agent can relay.
  The allowlist is what the skill's local workflow needs: `context`, `signals`, `context-signals`, `detect`, `detect-csp`, `ignores`, `ignore`, `shot`, `first-viewport`, `motion-capture`, `critique-storage`, `audit-storage`, `surface-brief`, `concept-seed`, `design-compact`, `doctor`, `engine-probe`, `--help`, and `hooks` or `hook-admin` with `status`, `off`, `ignore-rule`, `ignore-file` or `ignore-value`.
- Among the refused verbs are every verb that downloads or sends (`font-fetch` and `font-match` use Google Fonts, `generate-image` uses OpenAI, `foundations` fetches the project's live site and npm, `world` asks the account service), the comp-led build tools (`build-phase`, `comp-spec`, `comp-diff`, `component-review`, `embed-prompt`: they need image generation, and the scaffold page links Google Fonts), every verb that edits harness settings (`pin`, `hooks on`, `hooks reset`), and every verb that serves agent-written HTML to a browser (`serve-question`, the decision page with its sketches; `component-review`; `capture-server`; and live mode, `live` and every `live-*` verb, `live-server` included).
- Live mode is off for the same reason as sketches.
  Its server shows the variants the agent writes into the page, with its own script injected, in a browser it opens, and nothing checks what those variants load before they are shown.
  Bragi iterates on a page through the DevTools server, which the frontend workflow already reviews.
- Sketches are off, not filtered.
  The decision page serves each sketch with a CSP that lets it load Google Fonts and hands remote images to the browser, and it reads sketches the agent writes after the round is served, `.impeccable/questions/<key>.next.json` included, so no launcher check can see them first.
  Bragi shows pages through the DevTools server instead, and the agent asks its design questions with the harness's own question tool.
- `SKILL.md` starts with a paragraph saying all this, and the four reference lines that told the agent to run `npx impeccable` say what this install does instead.
  Each changed file says so in its first line, as Apache-2.0 asks.
- `scripts/data/` (a font catalog only `font-match` reads) is left out; upstream's `LICENSE` and `NOTICE.md` are copied in.
- `scripts/modern-screenshot.umd.js` is qq15725's `modern-screenshot`, MIT (Copyright (c) 2021-present wxm), bundled by upstream with no notice.
  It gets a first-line notice, and its MIT licence is appended to `NOTICE.md`.

What a trial loses: design directions come from the engine's local seed (`source: degraded`, no catalog challengers), there is no decision page, no HTML sketches and no live mode, there is no comp-led build path, and the design hook is never wired, so the agent runs `detect` itself as `impeccable context` asks.

The capture verbs (`shot`, `first-viewport`, `motion-capture`) and `detect <url>` start a headless browser whose DevTools port listens on 127.0.0.1 while they run (engine `crates/browser/src/cdp.rs:196` at the pinned commit).
That is allowed, and nothing else listens.
These verbs load whatever the page links in that browser, as the DevTools server does: a page that links Google Fonts fetches them.
The skill itself sends nothing.
`scripts/live-browser*.js` and `scripts/modern-screenshot.umd.js` are unused while live mode is off; they stay in the copy until a cleanup.

`scripts/tests/test-impeccable-offline` (in `mise run test`, a pre-commit hook and CI) fails on a launcher that could fetch the engine (any URL, any program or interpreter that could fetch, such as curl, wget, gh, nc, python, node or perl, `/dev/tcp`, a release URL, `IMPECCABLE_BIN`, `~/.impeccable/bin`, an `impeccable` on PATH), on a missing switch, on any package runner or fetcher in the skill's text, and on any file that is not part of the skill.
It also runs the launcher against a stand-in engine, with no network where the kernel allows an unprivileged network namespace and with every such program replaced by a stand-in that fails the test if called: every engine verb off the allowlist (the test keeps the engine's verb list), and a few made-up ones, must never reach it with any of several argument sets, `serve-question` among them with a sketch waiting in `.impeccable/questions/<key>.next.json`; every allowlisted verb must reach it exactly once, with every switch and the engine's own home, and neither a replaced nor a missing engine may run or fetch anything.
It checks modern-screenshot's notice, and with no arguments that the skill's pin equals the detector's.
With no arguments it also proves it still catches upstream's launcher (`scripts/tests/fixtures/impeccable-upstream/impeccable`) and one made-up skill per rule.

`scripts/check-impeccable-quiet` proves the real engine is quiet.
It runs the verbs an agent runs on a small page through the installed skill, in an unprivileged network namespace whose every outgoing packet is logged, with a scratch `HOME` and the real home read-only.
It exits 0 only when nothing but the kernel's own ARP and IPv6 link-local packets left, every verb exited as expected, and nothing was written outside the project and the engine's own home.

### Moving to a newer upstream commit

1. See what changed in the skill and in the engine: `gh api repos/pbakaus/impeccable/compare/<old>...<new> --jq '.files[] | "\(.status) \(.filename)"'`, and look at `.claude/skills/impeccable/`, `ENGINE_VERSION` and `crates/`.
2. Read every changed file under `.claude/skills/impeccable/` in full.
   Look for a new verb the text runs, a new `npx` or URL, a new file under `scripts/`, and a changed `LICENSE` or `NOTICE.md`.
3. If the engine version moved, read what the new engine sends: every `ureq` call site under `crates/` (the update check in `crates/context/src/context_cli.rs`, the roll and choice ping in `concept_seed.rs`, the account service in `crates/account/`, `font_fetch.rs`, `generate_image.rs`, `crates/cli/src/foundations/`), the switches that gate them (`crates/context/src/telemetry.rs`, `crates/account/src/sign_in_offer.rs`), and every use of the home folder (`homedir(` and `IMPECCABLE_HOME`).
   Add any new switch to the launcher and the test, and any new network verb to the launcher's refused list.
   Copy the engine's verb list (`KNOWN_VERBS` in `crates/cli/src/router.rs`, and the `live-*` verbs) into `engine_verbs` in `scripts/tests/test-impeccable-offline`; a new verb stays off unless it is read and added to both allowlists.
4. Run `scripts/vendor-skill impeccable <new-commit-sha>`.
   It stops on a file under `scripts/` it does not know and on a reference line it can no longer rewrite; teach it the new form, never edit the copy by hand.
   It runs `scripts/tests/test-impeccable-offline` before it replaces anything.
   It also copies the engine pin to `agents/.agents/design-checkers/impeccable/`.
5. Run `impeccable-detect --install`, then `scripts/check-impeccable-quiet`, then `mise run test`.
6. Read `git diff -- agents/.agents/skills/impeccable agents/.agents/design-checkers/impeccable` and commit.

### Ending the trial

The detector keeps its own pin, so removing the skill takes nothing `impeccable-detect` or `agent-setup` needs; `test-agent-setup` proves it ("the Impeccable trial removed").

1. Delete the skill and what only it uses: `git rm -r agents/.agents/skills/impeccable scripts/tests/test-impeccable-offline scripts/tests/fixtures/impeccable-upstream scripts/check-impeccable-quiet scripts/impeccable-quiet`.
2. Keep `agents/.agents/design-checkers/impeccable/` as it is: it is the detector's pin.
   In its `UPSTREAM`, drop the line about `scripts/vendor-skill`, and update it by hand from then on, as `design-checkers/README.md` says.
3. Remove the trial's lines: the two `impeccable` lines in `.gitignore`; in `.pre-commit-config.yaml`, the `impeccable-offline-tests` hook, the `live-browser.js` exclude of `check-added-large-files` and `impeccable` in the `agent-setup-tests` file pattern; `scripts/tests/test-impeccable-offline` in `mise.toml`; the `impeccable` entry, `prepare_impeccable`, `rewrite_once` and the other `impeccable` blocks in `scripts/vendor-skill`; and `impeccable` in `vendored_skills` in `scripts/tests/test-agent-setup` together with its "trial removed" section.
4. Edit the docs: this section and the Impeccable sentence in the top `README.md`; the pin row and "Updating on purpose" line in `design-checkers/README.md`; the `skills.list` comment, which should say the trial ended and why.
5. Run `mise run test`, then commit.
6. On each machine, run `agent-setup`, which removes the dangling `impeccable` link from every Claude config dir, and delete the engine's own home with `rm -rf ~/.local/state/impeccable-skill`.
   Keep `~/.local/share/design-checkers/impeccable/`: `impeccable-detect` runs that engine.
